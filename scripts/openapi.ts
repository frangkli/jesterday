import { writeFile } from "node:fs/promises";

import { OpenAPIGenerator } from "@orpc/openapi";
import * as z from "zod";

import { contract } from "#/shared/contract.ts";

// Writes the API as an OpenAPI file, for tools, and to compare with the one of the last version.
// Old phones keep using it, so nothing may be missing or stricter than it was.
const generator = new OpenAPIGenerator({
  schemaConverters: [
    {
      condition: (schema) => schema instanceof z.core.$ZodType,
      convert: (schema, { strategy: io }) => {
        if (!(schema instanceof z.core.$ZodType)) throw new Error("not a zod schema");
        // Zod and oRPC describe JSON Schema with types that differ in one odd corner.
        const json: object = z.toJSONSchema(schema, { io });
        return [!z.safeParse(schema, undefined).success, json];
      },
    },
  ],
});
const document = await generator.generate(contract, {
  info: { title: "API", version: "1" },
  servers: [{ url: "/api/v1" }],
});
await writeFile(process.argv[2] ?? "openapi.json", `${JSON.stringify(document, null, 2)}\n`);
