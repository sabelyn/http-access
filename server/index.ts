import path from "node:path";
import { parseArgs } from "node:util";
import { defaultPort, devClientPort } from "../shared/ports.ts";
import createApp from "./app.ts";
import { trustSystemCertificates } from "./certificates.ts";

const { values } = parseArgs({
  options: {
    port: { type: "string", short: "p" },
    dev: { type: "boolean", default: false },
  },
});

const port = Number(values.port ?? process.env.PORT ?? defaultPort);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("The port must be a whole number from 1 to 65535.");
  process.exit(1);
}

trustSystemCertificates();

const app = createApp({
  publicDir: path.resolve(import.meta.dirname, "../public"),
  ...(values.dev && { devOrigin: `http://localhost:${devClientPort}` }),
});

app.listen(port, "127.0.0.1", (error?: NodeJS.ErrnoException) => {
  if (error?.code === "EADDRINUSE") {
    console.error(
      `Port ${port} is already in use. HTTP Access may already be running at http://localhost:${port}. To use a different port, add --port and a number, such as --port ${port + 10}.`,
    );
    process.exit(1);
  }
  if (error) {
    throw error;
  }
  console.log(`HTTP Access is running at http://localhost:${port}`);
});
