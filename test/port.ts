import { once } from "node:events";
import type net from "node:net";

/** Lets a server listen, on a port that is free, and says which. */
export async function listenAnywhere(server: net.Server) {
  await once(server.listen(0, "127.0.0.1"), "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return address.port;
}
