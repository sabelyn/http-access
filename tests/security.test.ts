import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { networkInterfaces } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import tls from "node:tls";
import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import createApp from "../server/app.ts";
import { trustSystemCertificates } from "../server/certificates.ts";
import { maxRequestBytes } from "../shared/contract.ts";
import {
  closedPort,
  echo,
  listen,
  listenForTest,
  makeRequest,
  rawRequest,
  runApp,
  stop,
} from "./helpers.ts";

const devOrigin = "http://localhost:4781";

let port: number;
let target: string;
let targetHits: number;

beforeEach(async () => {
  targetHits = 0;
  target = await listenForTest((req, res) => {
    targetHits++;
    void echo(req, res);
  });
});

const startApp = async (options: { devOrigin?: string } = {}) => {
  const app = createServer(createApp({ publicDir: "client", ...options }));
  port = await listen(app);
  onTestFinished(() => stop(app));
};

const call = (
  headers: Record<string, string> = {},
  body = JSON.stringify(makeRequest({ url: target })),
) =>
  rawRequest(port, {
    method: "POST",
    path: "/api",
    body,
    headers: {
      host: `127.0.0.1:${port}`,
      origin: `http://127.0.0.1:${port}`,
      "content-type": "application/json",
      ...headers,
    },
  });

describe("Host", () => {
  beforeEach(() => startApp());

  test.each(["127.0.0.1", "localhost"])("allows %s", async name => {
    const host = `${name}:${port}`;
    const reply = await call({ host, origin: `http://${host}` });
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.text)).toMatchObject({ status: 200 });
  });

  test.each([
    "evil.example",
    "localhost.evil.example",
    "127.0.0.1.evil.example",
    "localhost",
    "127.0.0.1:1",
    "[::1]",
  ])("rejects %s", async host => {
    const reply = await call({ host, origin: `http://${host}` });
    expect(reply.status).toBe(403);
    expect(targetHits).toBe(0);
  });

  test("rejects other names on the same port", async () => {
    const host = `evil.example:${port}`;
    const reply = await call({ host, origin: `http://${host}` });
    expect(reply.status).toBe(403);
    expect(targetHits).toBe(0);
  });

  test("is checked for pages too", async () => {
    const page = (host: string) =>
      rawRequest(port, { path: "/", headers: { host } });
    expect((await page(`localhost:${port}`)).status).toBe(200);
    expect((await page(`evil.example:${port}`)).status).toBe(403);
  });
});

describe("Origin", () => {
  beforeEach(() => startApp());

  test.each(["http://evil.example", "null", "", devOrigin])(
    "rejects %j",
    async origin => {
      expect((await call({ origin })).status).toBe(403);
      expect(targetHits).toBe(0);
    },
  );

  test("rejects https and other ports on the same host", async () => {
    for (const origin of [
      `https://127.0.0.1:${port}`,
      "http://127.0.0.1:1",
      `http://localhost:${port}`,
    ]) {
      expect((await call({ origin })).status).toBe(403);
    }
    expect(targetHits).toBe(0);
  });

  test("is required", async () => {
    const reply = await rawRequest(port, {
      method: "POST",
      path: "/api",
      body: JSON.stringify(makeRequest({ url: target })),
      headers: { "content-type": "application/json" },
    });
    expect(reply.status).toBe(403);
    expect(targetHits).toBe(0);
  });
});

test("allows the Vite origin only in development", async () => {
  await startApp({ devOrigin });
  expect((await call({ origin: devOrigin })).status).toBe(200);
  expect((await call({ origin: "http://localhost:4782" })).status).toBe(403);
});

describe("API requests", () => {
  beforeEach(() => startApp());

  test.each(["text/plain", "application/x-www-form-urlencoded", ""])(
    "of type %j are rejected",
    async type => {
      expect((await call({ "content-type": type })).status).toBe(415);
      expect(targetHits).toBe(0);
    },
  );

  test("can't be made with GET", async () => {
    const path = `/api?url=${encodeURIComponent(target)}`;
    const headers = { host: `localhost:${port}` };
    expect((await rawRequest(port, { path, headers })).status).toBe(404);
    expect(targetHits).toBe(0);
  });

  test("don't allow cross-origin preflights", async () => {
    const reply = await rawRequest(port, {
      method: "OPTIONS",
      path: "/api",
      headers: {
        host: `127.0.0.1:${port}`,
        origin: "http://evil.example",
        "access-control-request-method": "POST",
      },
    });
    expect(reply.status).toBe(403);
  });

  test.each(["{bad", "[]", '{"method":"GET"}'])(
    "that are malformed get a failure: %s",
    async body => {
      const reply = await call({}, body);
      expect(reply.status).toBe(400);
      expect(JSON.parse(reply.text)).toMatchObject({
        kind: "failure",
        reason: "rejected",
      });
    },
  );

  test("over the old 100 KB limit are sent", async () => {
    const body = "x".repeat(500_000);
    const request = makeRequest({ url: target, method: "POST", body });
    const reply = await call({}, JSON.stringify(request));
    expect(JSON.parse(reply.text)).toMatchObject({ status: 200 });
  });

  test("over the size limit get a failure", async () => {
    const body = "x".repeat(2 * maxRequestBytes);
    const request = makeRequest({ url: target, method: "POST", body });
    const reply = await call({}, JSON.stringify(request));
    expect(reply.status).toBe(413);
    expect(JSON.parse(reply.text)).toMatchObject({ reason: "too-large" });
  });

  test("stop the outgoing request when they're canceled", async () => {
    let started = false;
    let closed = false;
    const url = await listenForTest((_req, res) => {
      started = true;
      res.on("close", () => (closed = true));
    });
    const controller = new AbortController();
    const pending = fetch(`http://127.0.0.1:${port}/api`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: `http://127.0.0.1:${port}`,
      },
      body: JSON.stringify(makeRequest({ url })),
      signal: controller.signal,
    });
    await expect.poll(() => started).toBe(true);
    controller.abort();
    await expect(pending).rejects.toThrow();
    await expect.poll(() => closed).toBe(true);
  });
});

describe("the server process", () => {
  test("only listens on 127.0.0.1", async () => {
    port = await closedPort();
    await runApp(["--port", String(port)]);
    expect((await call()).status).toBe(200);

    const addresses = Object.values(networkInterfaces())
      .flatMap(list => list ?? [])
      .filter(a => a.address !== "127.0.0.1" && !a.scopeid)
      .map(a => a.address);
    const answers = await Promise.all(
      addresses.map(host =>
        Promise.race([
          rawRequest(port, { host, path: "/" }).catch(() => "refused"),
          delay(1000, "no answer"),
        ]),
      ),
    );
    for (const answer of answers) {
      expect(answer).toBeTypeOf("string");
    }
  });

  test("doesn't log what is sent", async () => {
    port = await closedPort();
    const app = await runApp(["--port", String(port)]);
    const secret = "hunter2";
    const bodies = [
      makeRequest({ url: `${target}/?key=${secret}` }),
      makeRequest({ url: `http://127.0.0.1:1/?key=${secret}` }),
      makeRequest({
        url: target,
        method: "POST",
        body: secret,
        headers: [["Authorization", secret]],
      }),
    ].map(request => JSON.stringify(request));
    for (const body of [...bodies, `{"url": ${secret}`]) {
      await call({}, body);
    }
    expect(targetHits).toBe(2);
    expect(app.output()).not.toContain(secret);
  });

  test("explains what to do when its port is taken", async () => {
    const taken = Number(new URL(target).port);
    const app = await runApp(["--port", String(taken)]);
    expect(app.process.exitCode).toBe(1);
    expect(app.output()).toContain(`Port ${taken} is already in use`);
    expect(app.output()).toContain("--port");
  });

  test.each(["abc", "0", "70000", "1.5"])("rejects port %s", async value => {
    const app = await runApp(["--port", value]);
    expect(app.process.exitCode).toBe(1);
    expect(app.output()).toContain("port must be");
  });

  test("trusts NODE_EXTRA_CA_CERTS as well as the system's certificates", async () => {
    const file = (name: string) => `tests/fixtures/${name}`;
    const server = createHttpsServer(
      {
        key: readFileSync(file("localhost.key")),
        cert: readFileSync(file("localhost.crt")),
      },
      echo,
    );
    const tlsPort = await listen(server);
    onTestFinished(() => void server.close());
    const body = JSON.stringify(
      makeRequest({ url: `https://localhost:${tlsPort}` }),
    );

    port = await closedPort();
    await runApp(["--port", String(port)]);
    expect(JSON.parse((await call({}, body)).text)).toMatchObject({
      reason: "tls",
    });

    const environments: Record<string, string>[] = [
      { NODE_EXTRA_CA_CERTS: file("localhost.crt") },
      { NODE_OPTIONS: "--import=./tests/fixtures/fakeSystemStore.mjs" },
    ];
    for (const env of environments) {
      port = await closedPort();
      await runApp(["--port", String(port)], env);
      expect(JSON.parse((await call({}, body)).text)).toMatchObject({
        status: 200,
      });
    }
  });

  test("allows the Vite origin only with --dev", async () => {
    port = await closedPort();
    await runApp(["--port", String(port)]);
    expect((await call({ origin: devOrigin })).status).toBe(403);

    port = await closedPort();
    await runApp(["--port", String(port), "--dev"]);
    expect((await call({ origin: devOrigin })).status).toBe(200);
  });
});

test("system certificates are added to the trusted ones", () => {
  const trusted = (type: "default" | "system") =>
    tls
      .getCACertificates(type)
      .map(pem => new X509Certificate(pem).fingerprint256);
  const expected = [...trusted("default"), ...trusted("system")];
  trustSystemCertificates();
  const actual = new Set(trusted("default"));
  expect(expected.filter(print => !actual.has(print))).toEqual([]);
});
