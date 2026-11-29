import { readFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import tls from "node:tls";

const original = tls.getCACertificates;
const certificate = readFileSync(
  new URL("localhost.crt", import.meta.url),
  "utf8",
);

tls.getCACertificates = type =>
  type === "system" ? [certificate] : original(type);
syncBuiltinESMExports();
