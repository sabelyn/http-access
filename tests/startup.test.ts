import { describe, expect, test } from "vitest";
import { openCommand } from "../server/browser.ts";
import { closedPort, rawRequest, runApp } from "./helpers.ts";

const url = "http://localhost:4780";

test.each([
  ["win32", ["rundll32.exe", "url.dll,FileProtocolHandler", url]],
  ["darwin", ["open", url]],
  ["linux", ["xdg-open", url]],
] as const)("opens the browser on %s", (platform, command) => {
  expect(openCommand(platform, url)).toEqual(command);
});

describe("starting", () => {
  const start = async (args: string[], mode = "terminal") => {
    const port = await closedPort();
    const app = await runApp(["--port", String(port), ...args], {
      NODE_OPTIONS: "--import=./tests/fixtures/fakeBrowser.mjs",
      FAKE_BROWSER: mode,
    });
    const { status } = await rawRequest(port, {
      path: "/missing",
      headers: { host: `localhost:${port}` },
    });
    expect(status).toBe(404);
    return { port, app };
  };

  test("opens the browser", async () => {
    const { app, port } = await start([]);
    expect(app.output()).toMatch(
      new RegExp(`spawned .*http://localhost:${port}`),
    );
  });

  test.each([
    { args: ["--no-open"], mode: "terminal" },
    { args: ["--dev"], mode: "terminal" },
    { args: [], mode: "piped" },
  ])("doesn't open the browser with $args when $mode", async ({ args, mode }) => {
    const { app } = await start(args, mode);
    expect(app.output()).not.toContain("spawned");
  });

  test("keeps running when there is no browser to open", async () => {
    const { app } = await start([], "missing");
    expect(app.output()).toContain("spawned");
    expect(app.process.exitCode).toBeNull();
  });
});

test.each(["--help", "-h"])("%s shows the options", async flag => {
  const app = await runApp([flag]);
  expect(app.process.exitCode).toBe(0);
  expect(app.output()).toContain("--port");
  expect(app.output()).toContain("--no-open");
});

test.each([["--nope"], ["--port"], ["extra"]])(
  "explains the options when given %s",
  async arg => {
    const app = await runApp([arg]);
    expect(app.process.exitCode).toBe(1);
    expect(app.output()).toContain("Usage: http-access");
    expect(app.output()).not.toContain("at parseArgs");
  },
);
