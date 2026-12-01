import childProcess from "node:child_process";
import { EventEmitter } from "node:events";
import { syncBuiltinESMExports } from "node:module";

childProcess.spawn = (command, args) => {
  console.log(`spawned ${[command, ...args].join(" ")}`);
  const child = Object.assign(new EventEmitter(), { unref() {} });
  if (process.env.FAKE_BROWSER === "missing") {
    queueMicrotask(() => child.emit("error", new Error("ENOENT")));
  }
  return child;
};
syncBuiltinESMExports();

process.stdout.isTTY = process.env.FAKE_BROWSER !== "piped";
