import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test as base } from "@playwright/test";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

interface Target {
  url: string;
  hits: string[];
  closed: string[];
  deadUrl: string;
}

const test = base.extend<{ target: Target; heard: () => Promise<string[]> }>({
  target: async ({}, use) => {
    const hits: string[] = [];
    const closed: string[] = [];
    const server = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
      }
      const path = req.url ?? "";
      hits.push(`${req.method} ${path} ${body}`.trim());
      res.on("close", () => {
        if (!res.writableFinished) {
          closed.push(path);
        }
      });
      if (path === "/hang") {
        return;
      }
      if (path === "/slow") {
        setTimeout(() => res.end('"slow"'), 900);
      } else if (path === "/empty") {
        res.writeHead(204).end();
      } else if (path === "/redirect") {
        res.writeHead(302, { location: "/landed" }).end();
      } else if (path === "/long") {
        res.end(JSON.stringify({ a: "x".repeat(20000) }));
      } else if (path === "/png") {
        res.setHeader("content-type", "image/png").end("png");
      } else {
        res.setHeader("content-type", "application/json");
        res.end('{"b":1.0,"2":12345678901234567890}');
      }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const dead = createServer().listen(0, "127.0.0.1");
    await once(dead, "listening");
    const deadUrl = `http://127.0.0.1:${(dead.address() as AddressInfo).port}`;
    dead.close();
    await once(dead, "close");
    await use({ url: `http://127.0.0.1:${port}`, hits, closed, deadUrl });
    server.close();
    server.closeAllConnections();
  },

  heard: async ({ page }, use) => {
    await page.addInitScript(() => {
      const log: string[] = [];
      Object.assign(window, { heard: log });
      document.addEventListener("DOMContentLoaded", () => {
        new MutationObserver(mutations => {
          for (const { target, addedNodes } of mutations) {
            const element = target instanceof Element ? target : target.parentElement;
            if (!element?.closest("[role=status], [role=alert], [aria-live]")) {
              continue;
            }
            for (const node of addedNodes) {
              log.push(node.textContent ?? "");
            }
          }
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
      });
    });
    await use(() =>
      page.evaluate(() => (window as unknown as { heard: string[] }).heard),
    );
  },
});

const ui = (page: Page) => ({
  method: page.getByRole("combobox", { name: "Method" }),
  url: page.getByRole("textbox", { name: "Endpoint" }),
  send: page.getByRole("button", { name: "Send" }),
  cancel: page.getByRole("button", { name: "Cancel" }),
  body: page.getByRole("textbox", { name: "Request Body" }),
  headers: page.getByRole("textbox", { name: "Request Headers" }),
  follow: page.getByRole("checkbox", { name: "Follow redirects" }),
  timeout: page.getByRole("textbox", { name: "Timeout in seconds" }),
  status: page.getByRole("textbox", { name: "Status" }),
  responseBody: page.getByRole("textbox", { name: "Response Body" }),
  responseHeaders: page.getByRole("textbox", { name: "Response Headers" }),
  theme: page.getByRole("combobox", { name: "Select Theme" }),
});

test.beforeEach(async ({ page, heard: _heard }) => {
  await page.goto("/");
});

const expectNoViolations = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const found = violations.map(
    v => `${v.id}: ${v.nodes.map(n => n.html).join(" ")}`,
  );
  expect(found).toEqual([]);
};

test.describe("announcements", () => {
  test("give the status, size, and time", async ({ page, target, heard }) => {
    const { url, status } = ui(page);
    await url.fill(target.url);
    await url.press("Enter");
    await expect(status).toHaveValue(/^200 OK, 34 bytes, \d+ milliseconds?$/);
    expect(await heard()).toEqual([await status.inputValue()]);
  });

  test("say Sending only when it takes a while", async ({ page, target, heard }) => {
    const { url, status } = ui(page);
    await url.fill(`${target.url}/slow`);
    await url.press("Enter");
    await expect(status).toHaveValue("Sending");
    await expect(status).toHaveValue(/^200 OK/);
    expect(await heard()).toEqual(["Sending", await status.inputValue()]);
  });

  test("give the reason for a failure", async ({ page, target, heard }) => {
    const { url, status } = ui(page);
    await url.fill(target.deadUrl);
    await url.press("Enter");
    await expect(status).toHaveValue(/^Connection refused by/);
    expect(await heard()).toEqual([await status.inputValue()]);
  });

  test("repeat when the same thing happens twice", async ({ page, heard }) => {
    const { url } = ui(page);
    await url.press("Enter");
    await url.press("Enter");
    expect(await heard()).toEqual(["Enter a URL.", "Enter a URL."]);
  });

  test("include notes", async ({ page, target, heard }) => {
    const { url, body, status } = ui(page);
    await url.fill(target.url);
    await body.fill("{}");
    await url.press("Enter");
    await expect(status).toHaveValue(/^200 OK/);
    await expect(status).toHaveAccessibleDescription("Body not sent with GET.");
    expect(await heard()).toHaveLength(1);
    expect((await heard())[0]).toMatch(/^200 OK.*Body not sent/);
  });

  test("are cleared afterward, so they aren't read twice", async ({ page }) => {
    await ui(page).url.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Enter a URL.");
    await expect(page.getByRole("status")).toBeEmpty({ timeout: 7000 });
  });

  test("don't happen while typing", async ({ page, heard }) => {
    const { method, url, body, headers } = ui(page);
    await method.selectOption("POST");
    await url.pressSequentially("localhost");
    await body.pressSequentially("{bad");
    await headers.pressSequentially("nope");
    await url.focus();
    expect(await heard()).toEqual([]);
  });
});

test.describe("keyboard", () => {
  test("Ctrl+Enter sends once from every field, without moving focus", async ({ page, target }) => {
    const all = ui(page);
    await all.method.selectOption("POST");
    await all.url.fill(target.url);
    for (const [name, control] of Object.entries(all)) {
      await control.focus();
      const before = target.hits.length;
      await control.press("Control+Enter");
      await expect(all.status, name).toHaveValue(/^200 OK/);
      await page.waitForTimeout(100);
      expect(target.hits.length - before, name).toBe(1);
      await expect(control).toBeFocused();
    }
    expect(new Set(target.hits)).toEqual(new Set(["POST /"]));
  });

  test("Ctrl+Enter works when nothing has focus", async ({ page, target }) => {
    const { url, status } = ui(page);
    await url.fill(target.url);
    await url.blur();
    await page.keyboard.press("Control+Enter");
    await expect(status).toHaveValue(/^200 OK/);
  });

  test("Escape does nothing", async ({ page, target }) => {
    const { url, status, cancel } = ui(page);
    await url.fill(`${target.url}/slow`);
    await url.press("Enter");
    await url.press("Escape");
    await expect(cancel).toHaveAttribute("aria-disabled", "false");
    await expect(url).toBeFocused();
    await expect(url).toHaveValue(`${target.url}/slow`);
    await expect(status).toHaveValue(/^200 OK/);
  });

  test("Cancel stops the request and keeps focus", async ({ page, target, heard }) => {
    const { url, cancel, status } = ui(page);
    await expect(cancel).toHaveAttribute("aria-disabled", "true");
    await url.fill(`${target.url}/hang`);
    await url.press("Enter");
    await cancel.press("Enter");
    await expect(status).toHaveValue("Request canceled.");
    await expect(cancel).toBeFocused();
    await expect(cancel).toHaveAttribute("aria-disabled", "true");
    expect((await heard()).at(-1)).toBe("Request canceled.");
  });

  test("Tab reaches everything in order", async ({ page }) => {
    const all = ui(page);
    const order = [
      all.theme,
      all.method,
      all.url,
      all.send,
      all.cancel,
      all.body,
      all.headers,
      all.follow,
      all.timeout,
      all.status,
      all.responseBody,
      all.responseHeaders,
      page.getByRole("link", { name: "GitHub" }),
    ];
    for (const control of order) {
      await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
    }
  });

  test("only the latest request updates the response", async ({ page, target, heard }) => {
    const { url, responseBody, status } = ui(page);
    await url.fill(`${target.url}/slow`);
    await url.press("Enter");
    await url.fill(target.url);
    await url.press("Enter");
    await expect(status).toHaveValue(/^200 OK, 34 bytes/);
    await page.waitForTimeout(1200);
    await expect(responseBody).not.toHaveValue('"slow"');
    expect(await heard()).toHaveLength(1);
  });

  for (const next of ["", "valid"]) {
    test(`sending ${next || "an invalid request"} stops the one before it`, async ({ page, target, heard }) => {
      const { url, cancel, status } = ui(page);
      await url.fill(`${target.url}/hang`);
      await url.press("Enter");
      await expect.poll(() => target.hits).toEqual(["GET /hang"]);
      await url.fill(next && target.url);
      await url.press("Enter");
      await expect.poll(() => target.closed).toEqual(["/hang"]);
      await expect(status).toHaveValue(next ? /^200 OK/ : "");
      await expect(cancel).toHaveAttribute("aria-disabled", "true");
      await page.waitForTimeout(700);
      expect((await heard()).filter(text => text !== "Sending")).toHaveLength(1);
      expect((await heard()).at(-1)).toBe(
        (await status.inputValue()) || "Enter a URL.",
      );
    });
  }
});

test.describe("fields", () => {
  const cases: [
    field: "url" | "headers" | "timeout",
    values: { url?: string; headers?: string; timeout?: string },
    message: string,
  ][] = [
    ["url", { url: "" }, "Enter a URL."],
    ["url", { url: "ftp://a" }, "Enter an http or https URL."],
    ["url", { url: "http://127.0.0.1:6000" }, "Port 6000 is blocked."],
    ["headers", { headers: "nope" }, "Line 1 should be"],
    ["headers", { headers: "Expect: x" }, "isn't supported"],
    ["timeout", { timeout: "abc" }, "Enter a timeout"],
  ];

  for (const [field, values, message] of cases) {
    test(`tie "${message}" to ${field}`, async ({ page, target, heard }) => {
      const all = ui(page);
      await all.url.fill(target.url);
      for (const [name, value] of Object.entries(values)) {
        await all[name as keyof typeof values].fill(value);
      }
      await all.body.focus();
      await page.keyboard.press("Control+Enter");

      const control = all[field];
      await expect(control).toHaveAttribute("aria-invalid", "true");
      await expect(control).toHaveAccessibleDescription(new RegExp(message));
      await expect(all.body).toBeFocused();
      await expect(all.status).toHaveValue("");
      await expect(all.status).not.toHaveAccessibleDescription(/./);
      expect((await heard()).at(-1)).toContain(message);
      expect(await page.locator("[aria-invalid]").count()).toBe(1);
      await expectNoViolations(page);

      await all.url.fill(target.url);
      await all.headers.fill("");
      await all.timeout.fill("30");
      await all.send.press("Enter");
      await expect(all.status).toHaveValue(/^200 OK/);
      await expect(page.locator("[aria-invalid]")).toHaveCount(0);
    });
  }

  for (const field of ["url", "headers", "timeout"] as const) {
    test(`an error in ${field} is heard once when focus is there`, async ({ page, target, heard }) => {
      const all = ui(page);
      await all.url.fill(target.url);
      const control = all[field];
      await control.fill(field === "url" ? "" : "nope");
      for (const count of [1, 2]) {
        await control.press("Control+Enter");
        await expect.poll(heard).toHaveLength(count);
        await expect(control).toHaveAttribute("aria-invalid", "true");
        await expect(control).not.toHaveAccessibleDescription(/./);
        await expect(page.locator("p.error")).toBeVisible();
      }
      await page.keyboard.press("Tab");
      await expect(control).toHaveAccessibleDescription((await heard())[0] ?? "");
      await page.keyboard.press("Shift+Tab");
      await expect(control).toBeFocused();
      await expect(control).toHaveAccessibleDescription((await heard())[0] ?? "");
    });
  }

  test("send invalid JSON without comment", async ({ page, target, heard }) => {
    const { method, url, body, status } = ui(page);
    await method.selectOption("POST");
    await url.fill(target.url);
    await body.fill("{bad");
    await body.press("Control+Enter");
    await expect(status).toHaveValue(/^200 OK/);
    expect(target.hits).toEqual(["POST / {bad"]);
    await expect(body).not.toHaveAttribute("aria-invalid");
    expect(await heard()).toEqual([await status.inputValue()]);
  });

  test("have no descriptions unless something is wrong", async ({ page }) => {
    await expect(page.locator("[aria-describedby]")).toHaveCount(0);
  });

  test("keep what was typed after a failure", async ({ page, target }) => {
    const { url, body, headers, send, status } = ui(page);
    await url.fill(target.deadUrl);
    await body.fill("a");
    await headers.fill("b: c");
    await send.press("Enter");
    await expect(status).not.toHaveValue("");
    await expect(url).toHaveValue(target.deadUrl);
    await expect(body).toHaveValue("a");
    await expect(headers).toHaveValue("b: c");
  });
});

test.describe("responses", () => {
  const show = async (page: Page, url: string) => {
    const all = ui(page);
    await all.url.fill(url);
    await all.url.press("Enter");
    await expect(all.status).not.toHaveValue("");
    return all;
  };

  test("are formatted without being changed", async ({ page, target }) => {
    const { responseBody, responseHeaders } = await show(page, target.url);
    await expect(responseBody).toHaveValue(
      '{\n  "b": 1.0,\n  "2": 12345678901234567890\n}',
    );
    await expect(responseHeaders).toHaveValue(/^content-type: application\/json$/m);
  });

  test("say when they're empty", async ({ page, target }) => {
    const { status, responseBody } = await show(page, `${target.url}/empty`);
    await expect(status).toHaveValue(/^204 No Content, empty,/);
    await expect(responseBody).toHaveValue("Empty response");
  });

  test("describe binary data", async ({ page, target }) => {
    const { responseBody } = await show(page, `${target.url}/png`);
    await expect(responseBody).toHaveValue("Binary data, image/png, 3 bytes");
  });

  test("wrap long lines", async ({ page, target }) => {
    const { responseBody } = await show(page, `${target.url}/long`);
    const sizes = await responseBody.evaluate(e => [e.scrollWidth, e.clientWidth]);
    expect(sizes[0]).toBeLessThanOrEqual(sizes[1] ?? 0);
  });

  test("report redirects, or follow them", async ({ page, target }) => {
    const all = await show(page, `${target.url}/redirect`);
    await expect(all.status).toHaveValue(/^302 Found, redirects to \/landed,/);
    await all.follow.check();
    await all.url.press("Enter");
    await expect(all.status).toHaveValue(/^200 OK/);
    await expect(all.status).toHaveAccessibleDescription(
      `Redirected to ${target.url}/landed.`,
    );
  });

  test("are read-only", async ({ page }) => {
    const { status, responseBody, responseHeaders } = ui(page);
    for (const control of [status, responseBody, responseHeaders]) {
      await expect(control).not.toBeEditable();
    }
  });
});

test.describe("structure", () => {
  test("has a heading for each part, in order", async ({ page }) => {
    const headings = await page
      .getByRole("heading")
      .evaluateAll(list => list.map(h => `${h.tagName} ${h.textContent}`));
    expect(headings).toEqual([
      "H1 HTTP Access",
      "H2 Select Theme",
      "H2 Request",
      "H3 Method",
      "H3 Endpoint",
      "H3 Request Body",
      "H3 Request Headers",
      "H3 Options",
      "H2 Response",
      "H3 Status",
      "H3 Response Body",
      "H3 Response Headers",
      "H2 Help",
      "H2 Security Notice",
    ]);
    await expect(page.locator("label :is(h1, h2, h3, h4)")).toHaveCount(0);
  });

  test("has only one live region", async ({ page, target }) => {
    const regions = page.locator("[role=status], [role=alert], [aria-live]");
    await expect(regions).toHaveCount(1);
    for (const [url, message] of [
      ["", "Enter a URL."],
      [target.deadUrl, "Connection refused by"],
    ] as const) {
      await ui(page).url.fill(url);
      await ui(page).url.press("Enter");
      await expect(page.locator("p.error")).toContainText(message);
      await expect(regions).toHaveCount(1);
    }
  });

  for (const name of [
    "Dark Theme",
    "Light Theme",
    "High Contrast Dark Theme",
    "High Contrast Light Theme",
  ]) {
    test(`passes axe in the ${name}`, async ({ page, target }) => {
      const all = ui(page);
      await all.theme.selectOption(name);
      await expectNoViolations(page);

      await all.method.selectOption("POST");
      await all.url.fill(target.url);
      await all.body.fill("{bad");
      await all.url.press("Enter");
      await expect(all.status).toHaveValue(/^200 OK/);
      await expectNoViolations(page);

      await all.url.fill(target.deadUrl);
      await all.url.press("Enter");
      await expect(page.locator("p.error")).toContainText("Connection refused by");
      await expectNoViolations(page);

      await all.send.hover();
      await expectNoViolations(page);
    });
  }
});
