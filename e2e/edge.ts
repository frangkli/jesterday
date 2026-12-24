import http from "node:http";

/** Stands in for Railway's edge: sends each request to the current upstream, or answers 502. */
export async function startEdge() {
  let target: number | undefined;
  const server = http.createServer((request, response) => {
    const fail = () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(502).end();
    };
    if (!target) {
      fail();
      return;
    }
    const { url: path, method, headers } = request;
    const upstream = http.request(
      { port: target, path, method, headers, agent: false },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
        answer.on("error", () => response.destroy());
      },
    );
    upstream.on("error", fail);
    response.on("close", () => upstream.destroy());
    request.pipe(upstream);
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    to: (port?: number) => {
      target = port;
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
