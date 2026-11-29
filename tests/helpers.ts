import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { once } from "node:events";
import type { IncomingHttpHeaders, RequestListener, Server } from "node:http";
import { createServer, request as httpRequest } from "node:http";
import type { AddressInfo, Server as NetServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { onTestFinished } from "vitest";
import type { SendRequest } from "../shared/contract.ts";
import { defaultTimeoutMs } from "../shared/contract.ts";

export interface Echo {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

export const portOf = (server: NetServer) =>
  (server.address() as AddressInfo).port;

export const listen = async (server: NetServer): Promise<number> => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return portOf(server);
};

export const listenForTest = async (
  handler: RequestListener,
): Promise<string> => {
  const server = createServer(handler);
  const port = await listen(server);
  onTestFinished(() => stop(server));
  return `http://127.0.0.1:${port}`;
};

export const stop = (server: Server) => {
  server.close();
  server.closeAllConnections();
};

export const closedPort = async (): Promise<number> => {
  const server = createServer();
  const port = await listen(server);
  server.close();
  await once(server, "close");
  return port;
};

export const echo: RequestListener = async (req, res) => {
  let body = "";
  for await (const chunk of req.setEncoding("utf8")) {
    body += chunk;
  }
  const { method, url, headers } = req;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ method, url, headers, body }));
};

export const makeRequest = (
  request: Partial<SendRequest> = {},
): SendRequest => ({
  method: "GET",
  url: "",
  headers: [],
  body: "",
  followRedirects: false,
  timeoutMs: defaultTimeoutMs,
  ...request,
});

export interface RawReply {
  status: number;
  text: string;
}

export const rawRequest = async (
  port: number,
  options: {
    method?: string;
    path?: string;
    headers?: Record<string, string>;
    body?: string;
    host?: string;
  },
): Promise<RawReply> => {
  const { host = "127.0.0.1", body, ...rest } = options;
  const req = httpRequest({ host, port, agent: false, ...rest });
  req.end(body);
  const [res] = await once(req, "response");
  let text = "";
  for await (const chunk of res.setEncoding("utf8")) {
    text += chunk;
  }
  return { status: res.statusCode, text };
};

export interface RunningApp {
  process: ChildProcess;
  output: () => string;
}

export const runApp = async (
  args: string[],
  env: Record<string, string> = {},
): Promise<RunningApp> => {
  const child = spawn(process.execPath, ["server/index.ts", ...args], {
    env: { ...process.env, ...env },
  });
  onTestFinished(() => void child.kill());
  let output = "";
  child.stdout.on("data", data => (output += data));
  child.stderr.on("data", data => (output += data));

  const exited = once(child, "exit");
  while (!output.includes("HTTP Access is running") && child.exitCode === null) {
    await Promise.race([delay(20), exited]);
  }
  return { process: child, output: () => output };
};
