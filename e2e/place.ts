import { urlOf } from "../test/postgres.ts";

/** What each worker has for itself: two ports, a database and a folder. */
export function placeOf(worker: number) {
  const port = Number(process.env.E2E_PORT ?? 3199) + 2 * worker;
  const name = `e2e_${port}`;
  return {
    url: `http://localhost:${port}`,
    port,
    /** For a test that starts a server of its own. */
    otherPort: port + 1,
    name,
    env: { DATABASE_URL: urlOf(name), MEDIA_DIR: `.data/${name}`, LOCAL_TOOLS: "true" },
  };
}

/** The one of the worker that asks. */
export const place = placeOf(Number(process.env.TEST_PARALLEL_INDEX ?? 0));
