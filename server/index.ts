#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { defaultPort, devClientPort } from "../shared/ports.ts";
import createApp from "./app.ts";
import { openBrowser } from "./browser.ts";
import { trustSystemCertificates } from "./certificates.ts";

const usage = `Usage: http-access [options]

Options:
  -p, --port <number>  Use a different port. The default is ${defaultPort}.
  --no-open            Don't open the browser.
  -h, --help           Show this help.`;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readOptions() {
  try {
    return parseArgs({
      allowNegative: true,
      options: {
        port: { type: "string", short: "p" },
        open: { type: "boolean", default: true },
        dev: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    }).values;
  } catch (err) {
    return fail(`${(err as Error).message}\n\n${usage}`);
  }
}

const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
if (major < 24 || (major === 24 && minor < 5)) {
  fail(
    `HTTP Access needs Node 24.5 or newer. This is Node ${process.versions.node}.`,
  );
}

const values = readOptions();
if (values.help) {
  console.log(usage);
  process.exit();
}

const port = Number(values.port ?? process.env.PORT ?? defaultPort);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail("The port must be a whole number from 1 to 65535.");
}

trustSystemCertificates();

const app = createApp({
  publicDir: path.resolve(import.meta.dirname, "../public"),
  ...(values.dev && { devOrigin: `http://localhost:${devClientPort}` }),
});

app.listen(port, "127.0.0.1", (error?: NodeJS.ErrnoException) => {
  if (error?.code === "EADDRINUSE") {
    fail(
      `Port ${port} is already in use. HTTP Access may already be running at http://localhost:${port}. To use a different port, add --port and a number, such as --port ${port + 10}.`,
    );
  }
  if (error) {
    throw error;
  }
  const url = `http://localhost:${port}`;
  console.log(`HTTP Access is running at ${url}`);
  if (values.open && !values.dev && process.stdout.isTTY) {
    openBrowser(url);
  }
});
