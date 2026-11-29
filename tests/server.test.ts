import type { Server } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, expect, test } from "vitest";
import createApp from "../server/app.ts";

const target = createServer(async (req, res) => {
  if (req.url === "/redirect") {
    res.writeHead(302, { location: "/landed" }).end();
  } else if (req.url === "/gzip") {
    res.setHeader("content-encoding", "gzip").end(gzipSync('{"zipped":true}'));
  } else if (req.url === "/text") {
    res.end("plain text");
  } else if (req.url === "/cookies") {
    res.setHeader("set-cookie", ["a=1", "b=2"]).end("{}");
  } else if (req.url === "/teapot") {
    res.writeHead(418).end('{"short":"stout"}');
  } else {
    let body = "";
    for await (const chunk of req) {
      body += chunk;
    }
    const { method, url, headers } = req;
    res.end(JSON.stringify({ method, url, headers, body }));
  }
});
const app = createServer(createApp("dist/public"));

let targetUrl: string;
let appUrl: string;

const listen = async (server: Server) => {
  await new Promise<void>(resolve => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

const closedPort = async () => {
  const server = createServer();
  await listen(server);
  const { port } = server.address() as AddressInfo;
  await new Promise(resolve => server.close(resolve));
  return port;
};

const send = async (url: string, request: unknown) => {
  const query = new URLSearchParams({ url });
  const response = await fetch(`${appUrl}/api?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const body = (await response.json()) as any;
  return { status: response.status, body };
};

beforeAll(async () => {
  targetUrl = await listen(target);
  appUrl = await listen(app);
});

afterAll(() => {
  target.close();
  target.closeAllConnections();
  app.close();
  app.closeAllConnections();
});

test.each(["GET", "POST", "PUT", "PATCH", "DELETE"])(
  "sends %s",
  async method => {
    const { body } = await send(`${targetUrl}/thing`, { method });
    expect(body.status).toBe(200);
    expect(body.data).toMatchObject({ method, url: "/thing" });
  },
);

test.each(["POST", "PUT", "PATCH"])(
  "sends a JSON body with %s",
  async method => {
    const { body } = await send(targetUrl, { method, body: { name: "Vex" } });
    expect(body.data.body).toBe('{"name":"Vex"}');
    expect(body.data.headers["content-type"]).toBe("application/json");
  },
);

test("sends custom headers, which override the content type", async () => {
  const { body } = await send(targetUrl, {
    method: "POST",
    headers: { "X-Custom": "yes", "Content-Type": "application/ld+json" },
    body: {},
  });
  expect(body.data.headers).toMatchObject({
    "x-custom": "yes",
    "content-type": "application/ld+json",
  });
});

test("leaves percent encoding in the URL alone", async () => {
  const path = "/?q=100%25&r=a%2520b&s=100%";
  const { body } = await send(targetUrl + path, { method: "GET" });
  expect(body.data.url).toBe(path);
});

test("passes error statuses through", async () => {
  const { status, body } = await send(`${targetUrl}/teapot`, { method: "GET" });
  expect(status).toBe(200);
  expect(body).toMatchObject({ status: 418, data: { short: "stout" } });
  expect(body.statusText).toMatch(/teapot/i);
});

test("follows redirects", async () => {
  const { body } = await send(`${targetUrl}/redirect`, { method: "GET" });
  expect(body.data.url).toBe("/landed");
});

test("decompresses gzip", async () => {
  const { body } = await send(`${targetUrl}/gzip`, { method: "GET" });
  expect(body.data).toEqual({ zipped: true });
});

test("returns text that isn't JSON as a string", async () => {
  const { body } = await send(`${targetUrl}/text`, { method: "GET" });
  expect(body.data).toBe("plain text");
});

test("keeps cookies separate", async () => {
  const { body } = await send(`${targetUrl}/cookies`, { method: "GET" });
  expect(body.headers["set-cookie"]).toEqual(["a=1", "b=2"]);
});

test.each(["127.0.0.1", "localhost"])(
  "reports a refused connection to %s",
  async host => {
    const url = `http://${host}:${await closedPort()}/`;
    const { status, body } = await send(url, { method: "GET" });
    expect(status).toBe(400);
    expect(body.error).toContain("ECONNREFUSED");
  },
);

test("rejects unknown methods", async () => {
  const { status, body } = await send(targetUrl, { method: "BREW" });
  expect(status).toBe(400);
  expect(body.error).toContain("BREW");
});

test("rejects a missing URL", async () => {
  const response = await fetch(`${appUrl}/api`, { method: "POST" });
  expect(response.status).toBe(400);
});

test("reports bodies that are too large", async () => {
  const { status, body } = await send(targetUrl, {
    method: "POST",
    body: "x".repeat(200_000),
  });
  expect(status).toBe(413);
  expect(body.error).toBeTruthy();
});
