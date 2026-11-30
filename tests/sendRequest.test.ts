import { readFileSync } from "node:fs";
import { createServer as createHttpsServer } from "node:https";
import type { Server } from "node:http";
import { createServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from "vitest";
import type {
  FailureReply,
  ResponseReply,
  SendRequest,
} from "../shared/contract.ts";
import {
  maxRequestBytes,
  maxResponseBytes,
  maxTimeoutMs,
  methods,
} from "../shared/contract.ts";
import sendRequest from "../server/sendRequest.ts";
import type { Echo } from "./helpers.ts";
import { closedPort, echo, listen, listenForTest, makeRequest, stop } from "./helpers.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`fixtures/${name}`, import.meta.url));

let server: Server;
let base: string;

beforeAll(async () => {
  server = createServer(echo);
  base = `http://127.0.0.1:${await listen(server)}`;
});

afterAll(() => stop(server));

const send = (
  request: Partial<SendRequest>,
  signal = new AbortController().signal,
) => sendRequest(makeRequest({ url: base, ...request }), signal);

const sendOk = async (request: Partial<SendRequest>): Promise<ResponseReply> => {
  const reply = await send(request);
  if (reply.kind === "failure") {
    throw new Error(`${reply.reason}: ${reply.message}`);
  }
  return reply;
};

const sendBad = async (
  request: Partial<SendRequest>,
  signal?: AbortSignal,
): Promise<FailureReply> => {
  const reply = await send(request, signal);
  if (reply.kind === "response") {
    throw new Error(`Expected a failure, but got ${reply.status}`);
  }
  return reply;
};

const textOf = (reply: ResponseReply) =>
  Buffer.from(reply.body, "base64").toString();

const sendEcho = async (request: Partial<SendRequest>): Promise<Echo> =>
  JSON.parse(textOf(await sendOk(request)));

describe("methods", () => {
  test.each(methods.filter(m => m !== "HEAD"))("sends %s", async method => {
    expect(await sendEcho({ method })).toMatchObject({ method, body: "" });
  });

  test("sends HEAD", async () => {
    let method: string | undefined;
    const url = await listenForTest((req, res) => {
      method = req.method;
      res.setHeader("content-length", "1234").end();
    });
    const reply = await sendOk({ method: "HEAD", url });
    expect(method).toBe("HEAD");
    expect(reply).toMatchObject({ status: 200, size: 0 });
    expect(reply.headers).toContainEqual(["content-length", "1234"]);
  });
});

describe("URLs", () => {
  test.each(["/?q=100%25", "/?q=a%2520b", "/?q=100%", "/a%2Fb"])(
    "sends %s unchanged",
    async path => {
      expect((await sendEcho({ url: base + path })).url).toBe(path);
    },
  );

  test("adds http:// when there's no scheme", async () => {
    const url = base.replace("http://127.0.0.1", "localhost") + "/x";
    expect((await sendEcho({ url })).url).toBe("/x");
  });

  test.each(["data:text/plain,hi", "file:///c:/x", "", "http://u:p@a.com"])(
    "rejects %j",
    async url => {
      expect(await sendBad({ url })).toMatchObject({
        reason: "invalid-url",
        field: "url",
      });
    },
  );

  test("explains blocked ports", async () => {
    const reply = await sendBad({ url: "http://127.0.0.1:6000" });
    expect(reply).toMatchObject({ reason: "blocked-port", field: "url" });
    expect(reply.message).toContain("6000");
  });
});

describe("bodies", () => {
  const withBody = ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

  test.each(withBody)("sends the body with %s", async method => {
    const { body } = await sendEcho({ method, body: '{"a":1}' });
    expect(body).toBe('{"a":1}');
  });

  test.each(["{bad", "false", "0", "null", '""', " ", '{ "a" : 1.0 }\n', "☃"])(
    "sends %j exactly as typed",
    async body => {
      expect((await sendEcho({ method: "POST", body })).body).toBe(body);
    },
  );

  test("sends nothing when there's no body", async () => {
    const { body, headers } = await sendEcho({ method: "POST" });
    expect(body).toBe("");
    expect(headers["content-length"]).toBe("0");
    expect(headers["content-type"]).toBeUndefined();
  });

  test.each(["GET", "HEAD"] as const)(
    "leaves the body out of %s and says so",
    async method => {
      const { notes } = await sendOk({ method, body: "{}" });
      expect(notes).toHaveLength(1);
      expect(notes[0]).toContain("Body not sent");
    },
  );

  test("sends bodies over the old 100 KB limit", async () => {
    const body = "x".repeat(500_000);
    const reply = await sendEcho({ method: "POST", body });
    expect(reply.body.length).toBe(body.length);
  });

  test("reports bodies over the limit", async () => {
    const body = "x".repeat(maxRequestBytes + 1);
    expect(await sendBad({ method: "POST", body })).toMatchObject({
      reason: "too-large",
      field: "body",
    });
  });
});

describe("request headers", () => {
  test("defaults the content type and user agent", async () => {
    const { headers } = await sendEcho({ method: "POST", body: "{bad" });
    expect(headers["content-type"]).toBe("application/json");
    expect(headers["user-agent"]).toBe("http-access");
  });

  test("lets the user override them", async () => {
    const { headers } = await sendEcho({
      method: "POST",
      body: "a=b",
      headers: [
        ["Content-Type", "application/x-www-form-urlencoded"],
        ["USER-AGENT", "me"],
      ],
    });
    expect(headers).toMatchObject({
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "me",
    });
  });

  test("sends headers a browser wouldn't allow", async () => {
    const { headers } = await sendEcho({
      headers: [
        ["Referer", "http://other.test/a"],
        ["Cookie", "a=1"],
        ["Origin", "http://other.test"],
      ],
    });
    expect(headers).toMatchObject({
      referer: "http://other.test/a",
      cookie: "a=1",
      origin: "http://other.test",
    });
  });

  test("allows a Host that matches the URL", async () => {
    const host = new URL(base).host;
    const { headers } = await sendEcho({ headers: [["Host", host]] });
    expect(headers.host).toBe(host);
  });

  test.each(["Accept", "Accept-Language", "Accept-Encoding"])(
    "lets the user override %s",
    async name => {
      const { headers } = await sendEcho({ headers: [[name, "custom"]] });
      expect(headers[name.toLowerCase()]).toBe("custom");
    },
  );

  test("notes that Sec-Fetch-Mode is replaced", async () => {
    const { notes } = await sendOk({ headers: [["Sec-Fetch-Mode", "x"]] });
    expect(notes[0]).toContain("Sec-Fetch-Mode");
  });

  test.each([
    ["bad name", "x"],
    ["", "x"],
    ["X-Snowman", "☃"],
    ["X-Newline", "a\nb"],
    ["Host", "other.test"],
    ["Expect", "100-continue"],
    ["Transfer-Encoding", "chunked"],
    ["Upgrade", "websocket"],
    ["Keep-Alive", "5"],
    ["Content-Length", "2"],
    ["Content-Length", "99"],
  ])("explains why %j: %j can't be sent", async (name, value) => {
    const reply = await sendBad({
      method: "POST",
      body: "abc",
      headers: [["a", "1"], ["", ""], [name, value]],
    });
    expect(reply).toMatchObject({
      reason: "invalid-header",
      field: "headers",
      header: { index: 2 },
    });
    expect(reply.message.toLowerCase()).toContain(name.toLowerCase());
  });

  test.each(["Expect", "Transfer-Encoding", "Upgrade", "Keep-Alive"])(
    "says that fetch doesn't support %s",
    async name => {
      const { message } = await sendBad({ headers: [[name, "x"]] });
      expect(message).toContain("isn't supported");
    },
  );

  test("skips blank headers", async () => {
    const { headers } = await sendEcho({ headers: [["", ""], ["x-a", "b"]] });
    expect(headers["x-a"]).toBe("b");
  });

  test("allows a correct Content-Length", async () => {
    const { body } = await sendEcho({
      method: "POST",
      body: "abc",
      headers: [["Content-Length", "3"]],
    });
    expect(body).toBe("abc");
  });

  test("rejects Content-Length on a request without a body", async () => {
    const reply = await sendBad({ headers: [["Content-Length", "5"]] });
    expect(reply.reason).toBe("invalid-header");
  });
});

describe("redirects", () => {
  const redirecting = () =>
    listenForTest((req, res) => {
      if (req.url === "/loop") {
        res.writeHead(302, { location: "/loop" }).end();
      } else if (req.url === "/start") {
        res.writeHead(302, { location: "/end" }).end("moved");
      } else {
        res.end("landed");
      }
    });

  test("are reported with their location", async () => {
    const reply = await sendOk({ url: `${await redirecting()}/start` });
    expect(reply).toMatchObject({ status: 302, redirected: false });
    expect(reply.headers).toContainEqual(["location", "/end"]);
    expect(textOf(reply)).toBe("moved");
  });

  test("are followed when asked", async () => {
    const url = await redirecting();
    const reply = await sendOk({ url: `${url}/start`, followRedirects: true });
    expect(reply).toMatchObject({
      status: 200,
      redirected: true,
      url: `${url}/end`,
    });
  });

  test("that never end are reported", async () => {
    const url = `${await redirecting()}/loop`;
    const reply = await sendBad({ url, followRedirects: true });
    expect(reply.reason).toBe("redirects");
  });
});

describe("responses", () => {
  test("include the status, type, size, and duration", async () => {
    const url = await listenForTest((_req, res) => {
      res.writeHead(418, "Short And Stout", { "content-type": "text/plain" });
      setTimeout(() => res.end("12345"), 30);
    });
    const reply = await sendOk({ url });
    expect(reply).toMatchObject({
      status: 418,
      statusText: "Short And Stout",
      contentType: "text/plain",
      size: 5,
      truncated: false,
      notes: [],
    });
    expect(reply.durationMs).toBeGreaterThanOrEqual(20);
  });

  test("keep every byte of a binary body", async () => {
    const bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
    const url = await listenForTest((_req, res) => res.end(bytes));
    const { body } = await sendOk({ url });
    expect(Buffer.from(body, "base64").equals(bytes)).toBe(true);
  });

  test.each(["", "0", "false", "12345678901234567890", '{"b":1.0,"2":0,"b":2}'])(
    "keep %j as it was sent",
    async text => {
      const url = await listenForTest((_req, res) => res.end(text));
      expect(textOf(await sendOk({ url }))).toBe(text);
    },
  );

  test("can be empty", async () => {
    const url = await listenForTest((_req, res) => res.writeHead(204).end());
    expect(await sendOk({ url })).toMatchObject({
      status: 204,
      body: "",
      size: 0,
    });
  });

  test("are decompressed, and measured afterward", async () => {
    const text = "a".repeat(10_000);
    const zipped = gzipSync(text);
    const url = await listenForTest((_req, res) =>
      res
        .writeHead(200, {
          "content-encoding": "gzip",
          "content-length": zipped.length,
        })
        .end(zipped),
    );
    const reply = await sendOk({ url });
    expect(textOf(reply)).toBe(text);
    expect(reply.size).toBe(text.length);
  });

  test("keep cookies separate and join other repeated headers", async () => {
    const url = await listenForTest((_req, res) => {
      res.setHeader("Set-Cookie", ["a=1", "b=2"]);
      res.setHeader("X-Many", ["1", "2"]);
      res.end();
    });
    const { headers } = await sendOk({ url });
    expect(headers).toContainEqual(["set-cookie", "a=1"]);
    expect(headers).toContainEqual(["set-cookie", "b=2"]);
    expect(headers).toContainEqual(["x-many", "1, 2"]);
  });

  test("at the size limit are kept whole", async () => {
    const url = await listenForTest((_req, res) =>
      res.end(Buffer.alloc(maxResponseBytes)),
    );
    expect(await sendOk({ url })).toMatchObject({
      size: maxResponseBytes,
      truncated: false,
      notes: [],
    });
  });

  test("over the size limit are cut off, with a note", async () => {
    const url = await listenForTest((_req, res) => {
      const write = () => {
        while (!res.destroyed && res.write(Buffer.alloc(65536)));
      };
      res.on("drain", write);
      write();
    });
    const reply = await sendOk({ url });
    expect(reply).toMatchObject({ size: maxResponseBytes, truncated: true });
    expect(reply.notes[0]).toContain("5 MB");
  });
});

describe("failures", () => {
  test.each(["127.0.0.1", "localhost"])("report refused by %s", async host => {
    const url = `http://${host}:${await closedPort()}`;
    const reply = await sendBad({ url });
    expect(reply.reason).toBe("refused");
    expect(reply.message).toContain(host);
  });

  test("report unknown hosts", async () => {
    const reply = await sendBad({ url: "http://nothing.invalid" });
    expect(reply.reason).toBe("dns");
    expect(reply.message).toContain("nothing.invalid");
  });

  test("report a connection closed before the response", async () => {
    const url = await listenForTest(req => req.socket.destroy());
    expect((await sendBad({ url })).reason).toBe("closed");
  });

  test("report a connection closed partway through", async () => {
    const url = await listenForTest((_req, res) => {
      res.writeHead(200, { "content-length": 50 }).write("x");
      setTimeout(() => res.destroy(), 30);
    });
    expect((await sendBad({ url })).reason).toBe("closed");
  });

  test("report replies that aren't HTTP", async () => {
    const raw = createNetServer(s => s.end("garbage\r\n\r\n"));
    const port = await listen(raw);
    onTestFinished(() => void raw.close());
    const reply = await sendBad({ url: `http://127.0.0.1:${port}` });
    expect(reply.reason).toBe("bad-response");
  });

  test("report bad compression", async () => {
    const url = await listenForTest((_req, res) =>
      res.setHeader("content-encoding", "gzip").end("not gzip"),
    );
    expect((await sendBad({ url })).reason).toBe("bad-response");
  });

  test("report untrusted certificates, and what to do", async () => {
    const tls = createHttpsServer(
      { key: fixture("localhost.key"), cert: fixture("localhost.crt") },
      echo,
    );
    const port = await listen(tls);
    onTestFinished(() => void tls.close());
    const reply = await sendBad({ url: `https://localhost:${port}` });
    expect(reply.reason).toBe("tls");
    expect(reply.message).toContain("isn't trusted");
  });

  test("report HTTPS to a server that only speaks HTTP", async () => {
    const reply = await sendBad({ url: base.replace("http:", "https:") });
    expect(reply.reason).toBe("tls");
    expect(reply.message).toContain("connect securely");
  });
});

describe("timeouts", () => {
  test("cover a server that never answers", async () => {
    const url = await listenForTest(() => {});
    const reply = await sendBad({ url, timeoutMs: 50 });
    expect(reply).toMatchObject({ reason: "timeout" });
    expect(reply.message).toContain("0.05 seconds");
  });

  test("cover a response that stalls", async () => {
    const url = await listenForTest((_req, res) => void res.write("x"));
    expect((await sendBad({ url, timeoutMs: 50 })).reason).toBe("timeout");
  });

  test.each([0, -1, NaN, Infinity, maxTimeoutMs + 1])(
    "of %s are rejected",
    async timeoutMs => {
      expect(await sendBad({ timeoutMs })).toMatchObject({
        reason: "invalid-timeout",
        field: "timeout",
      });
    },
  );
});

describe("cancel", () => {
  test.each(["before", "during"])(
    "stops the outgoing request %s the response body",
    async when => {
      let closed = false;
      const url = await listenForTest((_req, res) => {
        res.on("close", () => (closed = true));
        if (when === "during") {
          res.write("x");
        }
      });
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 50);
      const reply = await sendBad({ url }, controller.signal);
      expect(reply.reason).toBe("canceled");
      await delay(50);
      expect(closed).toBe(true);
    },
  );
});
