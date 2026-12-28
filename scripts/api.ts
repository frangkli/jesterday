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
  format?: string;
  multipleOf?: number;
}
type Way = "takes" | "gives";
export interface Api {
  routes: Record<string, Record<Way, Schema> & { fails?: Record<string, object> }>;
  /** Apart, because what has a default may be left out of a request but is in every answer. */
  shapes: Record<Way, Record<string, Schema>>;
}

/** The API as it is now. A shape with a name is written down once. */
export function describeApi(): Api {
  const names = z.registry<{ id: string }>();
  for (const [id, shape] of Object.entries(shapes)) names.add(shape, { id });
  const found: Record<Way, Record<string, object>> = { takes: {}, gives: {} };
  const describe = (schema: unknown, way: Way) => {
    if (!(schema instanceof z.core.$ZodType)) return { type: "object" };
    const {
      $defs,
      $schema: _,
      ...rest
    } = z.toJSONSchema(schema, {
      io: way === "takes" ? "input" : "output",
      metadata: names,
      override({ jsonSchema: json }) {
        // Zod says these of every whole number and object.
        if (json.maximum === Number.MAX_SAFE_INTEGER) delete json.maximum;
        if (json.minimum === Number.MIN_SAFE_INTEGER) delete json.minimum;
        delete json.additionalProperties;
      },
    });
    Object.assign(found[way], $defs);
    return rest;
  };
  const routes: Record<string, object> = {};
  traverseContractProcedures({ router: contract, path: [] }, ({ contract: procedure }) => {
    const { route, inputSchema, outputSchema, errorMap } = procedure["~orpc"];
    const stream = getEventIteratorSchemaDetails(outputSchema)?.yields;
    routes[`${route.method} ${route.path}`] = {
      takes: describe(inputSchema, "takes"),
      gives: describe(stream ?? outputSchema, "gives"),
      fails: Object.keys(errorMap).length > 0 ? errorMap : undefined,
    };
  });
  return JSON.parse(JSON.stringify({ routes, shapes: found }));
}

interface Kind extends Schema {
  name?: string;
}

/**
 * Whatever breaks a client that only knows `was`: it can no longer send what it always sent, or gets
 * what it can't read. New routes, new fields and new words in an answer break nothing. A word that is
 * gone from an answer does, because it could have been renamed.
 */
export function findBreaks(was: Api, is: Api): string[] {
  /** Everything a value can be, one by one. */
  function kindsOf({ $ref, anyOf, oneOf, ...schema }: Kind, named: Record<string, Schema>): Kind[] {
    const name = $ref?.split("/").at(-1);
    if (name) return kindsOf(Object.assign({ name }, named[name]), named);
    const either = anyOf ?? oneOf;
    if (either) return either.flatMap((one) => kindsOf(one, named));
    const { type, enum: words, ...rest } = schema;
    if (Array.isArray(type)) return type.map((one) => Object.assign({ type: one }, rest));
    return words ? words.map((word) => Object.assign({ type, const: word }, rest)) : [schema];
  }

  function compare(before: Schema, after: Schema, way: Way, at: string): string[] {
    const old = kindsOf(before, was.shapes[way]);
    const now = kindsOf(after, is.shapes[way]);
    const breaks: string[] = [];
    const found = new Set<Kind>();
    for (const one of old) {
      const [like] = now
        .filter((other) => (way === "takes" ? fits(one, other) : fits(other, one)))
        .toSorted((a, b) => distance(a, one) - distance(b, one));
      if (like) {
        found.add(like);
        breaks.push(...pair(one, like, way, at));
      } else if (way === "takes") breaks.push(`${at} can no longer be ${String(one.type)}`);
    }
    if (way === "gives")
      for (const one of now)
        if (!found.has(one) && (one.type === "object" || !old.some((other) => fits(one, other))))
          breaks.push(`${at} can now be ${one.name ?? String(one.type)}`);
    return breaks;
  }

  /** Two kinds of the same type. */
  function pair(old: Kind, now: Kind, way: Way, place: string): string[] {
    const at = old.name ?? place;
    const breaks = way === "takes" ? findStricter(old, now, at) : [];
    if (old.const !== undefined && now.const !== undefined && old.const !== now.const)
      breaks.push(`${at} can no longer be “${old.const}”`);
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

/** Every whole number is a number. */
const fits = (sent: Schema, known: Schema) =>
  sent.type === known.type || (sent.type === "integer" && known.type === "number");

/** To find the one that is meant to be the same: how many fields and words only one of them has. */
function distance(one: Schema, other: Schema) {
  const [fields, others] = [one, other].map(
    ({ properties = {}, const: word }) =>
      new Set([word, ...Object.entries(properties).map(([key, field]) => `${key} ${field.const}`)]),
  );
  return fields!.symmetricDifference(others!).size;
}

function findStricter(old: Schema, now: Schema, at: string) {
  const breaks: string[] = [];
  for (const [limit, stricter] of LIMITS) {
    const [before, after] = [old[limit], now[limit]];
    if (after !== undefined && (before === undefined || (after - before) * stricter > 0))
      breaks.push(`${at} has a stricter ${limit}: ${after}`);
  }
  for (const rule of ["format", "pattern", "multipleOf"] as const)
    if (now[rule] !== undefined && now[rule] !== old[rule])
      breaks.push(`${at} has another ${rule}: ${now[rule]}`);
  if (now.const !== undefined && old.const === undefined)
    breaks.push(`${at} can now only be certain words`);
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
