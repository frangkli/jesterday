import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { getEventIteratorSchemaDetails } from "@orpc/contract";
import { traverseContractProcedures } from "@orpc/server";
import * as z from "zod";

import { contract, shapes } from "#/shared/contract.ts";

/** What clients were promised: every route and shape, as `vp run api` last wrote them down. */
export const RECORD = path.join(import.meta.dirname, "../test/api.json");

/** Which way each of these gets stricter. */
const LIMITS = [
  ["minLength", 1],
  ["minItems", 1],
  ["minimum", 1],
  ["exclusiveMinimum", 1],
  ["maxLength", -1],
  ["maxItems", -1],
  ["maximum", -1],
  ["exclusiveMaximum", -1],
] as const;

/** The part of JSON Schema that the contract needs. */
interface Schema extends Partial<Record<(typeof LIMITS)[number][0], number>> {
  $ref?: string;
  type?: string | string[];
  const?: string;
  enum?: string[];
  anyOf?: Schema[];
  oneOf?: Schema[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  pattern?: string;
}
export interface Api {
  routes: Record<string, { takes: Schema; gives: Schema; fails?: Record<string, object> }>;
  shapes: Record<string, Schema>;
}

/** The API as it is now. A shape with a name is written down once. */
export function describeApi(): Api {
  const names = z.registry<{ id: string }>();
  for (const [id, shape] of Object.entries(shapes)) names.add(shape, { id });
  const found: Record<string, object> = {};
  const describe = (schema: unknown, io: "input" | "output") => {
    if (!(schema instanceof z.core.$ZodType)) return { type: "object" };
    const {
      $defs,
      $schema: _,
      ...rest
    } = z.toJSONSchema(schema, {
      io,
      metadata: names,
      override({ jsonSchema: json }) {
        // Zod says these of every whole number, date and object.
        if (json.maximum === Number.MAX_SAFE_INTEGER) delete json.maximum;
        if (json.minimum === Number.MIN_SAFE_INTEGER) delete json.minimum;
        if (json.format) delete json.pattern;
        delete json.additionalProperties;
      },
    });
    Object.assign(found, $defs);
    return rest;
  };
  const routes: Record<string, object> = {};
  traverseContractProcedures({ router: contract, path: [] }, ({ contract: procedure }) => {
    const { route, inputSchema, outputSchema, errorMap } = procedure["~orpc"];
    const stream = getEventIteratorSchemaDetails(outputSchema)?.yields;
    routes[`${route.method} ${route.path}`] = {
      takes: describe(inputSchema, "input"),
      gives: describe(stream ?? outputSchema, "output"),
      fails: Object.keys(errorMap).length > 0 ? errorMap : undefined,
    };
  });
  const sorted = Object.entries(found).toSorted(([a], [b]) => (a < b ? -1 : 1));
  return JSON.parse(JSON.stringify({ routes, shapes: Object.fromEntries(sorted) }));
}

type Way = "takes" | "gives";
interface Kind extends Schema {
  name?: string;
}

/**
 * Whatever breaks a client that only knows `was`: it can no longer send what it always sent, or gets
 * what it can't read. New routes, new fields and new words in an answer break nothing.
 */
export function findBreaks(was: Api, is: Api): string[] {
  /** Everything a value can be, one by one. */
  function kindsOf({ $ref, anyOf, oneOf, ...schema }: Kind, named: Api["shapes"]): Kind[] {
    const name = $ref?.split("/").at(-1);
    if (name) return kindsOf(Object.assign({ name }, named[name]), named);
    const either = anyOf ?? oneOf;
    if (either) return either.flatMap((one) => kindsOf(one, named));
    const { type, enum: words, ...rest } = schema;
    if (Array.isArray(type)) return type.map((one) => Object.assign({ type: one }, rest));
    return words ? words.map((word) => Object.assign({ type, const: word }, rest)) : [schema];
  }

  function compare(before: Schema, after: Schema, way: Way, at: string): string[] {
    const [old, now] = [kindsOf(before, was.shapes), kindsOf(after, is.shapes)];
    const [sent, known] = way === "takes" ? [old, now] : [now, old];
    return sent.flatMap((one) => {
      const [like] = known
        .filter(({ type }) => type === one.type)
        .toSorted((a, b) => distance(a, one) - distance(b, one));
      if (like) return way === "takes" ? pair(one, like, way, at) : pair(like, one, way, at);
      return [`${at} ${way === "takes" ? "can’t be" : "can now be"} ${String(one.type)}`];
    });
  }

  /** Two kinds of the same type. */
  function pair(old: Kind, now: Kind, way: Way, place: string): string[] {
    const at = old.name ?? place;
    const breaks = way === "takes" ? findStricter(old, now, at) : [];
    for (const [key, before] of Object.entries(old.properties ?? {})) {
      const after = now.properties?.[key];
      if (after) breaks.push(...compare(before, after, way, `${at}.${key}`));
      else breaks.push(`${at}.${key} is gone`);
      if (after && way === "gives" && old.required?.includes(key) && !now.required?.includes(key))
        breaks.push(`${at}.${key} can now be missing`);
    }
    if (old.items && now.items) breaks.push(...compare(old.items, now.items, way, `${at}[]`));
    return breaks;
  }

  const breaks = new Set<string>();
  for (const [route, { takes, gives, fails = {} }] of Object.entries(was.routes)) {
    const after = is.routes[route];
    if (after) {
      for (const words of compare(takes, after.takes, "takes", route)) breaks.add(words);
      for (const words of compare(gives, after.gives, "gives", route)) breaks.add(words);
      for (const [code, error] of Object.entries(fails))
        if (JSON.stringify(error) !== JSON.stringify(after.fails?.[code]))
          breaks.add(`${route} no longer fails with the same ${code}`);
    } else breaks.add(`${route} is gone`);
  }
  return [...breaks];
}

/** To find the one that is meant to be the same: how many fields only one of them has. */
function distance(one: Schema, other: Schema) {
  const [fields, others] = [one, other].map(
    ({ properties = {} }) => new Set(Object.keys(properties)),
  );
  return fields!.symmetricDifference(others!).size + (one.const === other.const ? 0 : 1);
}

function findStricter(old: Schema, now: Schema, at: string) {
  const breaks: string[] = [];
  for (const [limit, stricter] of LIMITS) {
    const [before, after] = [old[limit], now[limit]];
    if (after !== undefined && (before === undefined || (after - before) * stricter > 0))
      breaks.push(`${at} has a stricter ${limit}: ${after}`);
  }
  if (now.pattern !== undefined && now.pattern !== old.pattern)
    breaks.push(`${at} has another pattern: ${now.pattern}`);
  if (now.const !== undefined && now.const !== old.const)
    breaks.push(`${at} can’t be “${old.const}”`);
  for (const key of now.required ?? [])
    if (!old.required?.includes(key)) breaks.push(`${at}.${key} has to be sent`);
  return breaks;
}

if (import.meta.main) {
  const now = describeApi();
  const breaks = existsSync(RECORD)
    ? findBreaks(JSON.parse(readFileSync(RECORD, "utf8")), now)
    : [];
  if (breaks.length > 0) {
    console.error(["This breaks clients that people already have:", ...breaks].join("\n- "));
    process.exit(1);
  }
  writeFileSync(RECORD, JSON.stringify(now));
}
