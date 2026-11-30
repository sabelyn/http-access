import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test as base } from "@playwright/test";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export { expect };

interface Target {
  url: string;
  hits: string[];
  closed: string[];
  deadUrl: string;
}

export const test = base.extend<{ target: Target; heard: () => Promise<string[]> }>({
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
      } else if (path === "/headers") {
        res.end(JSON.stringify(req.headers));
      } else if (path === "/long") {
        res.end(JSON.stringify({ a: "x".repeat(20000) }));
      } else if (path === "/missing") {
        res.writeHead(404).end();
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

export const ui = (page: Page) => ({
  method: page.getByRole("combobox", { name: "Method" }),
  url: page.getByRole("textbox", { name: "Endpoint" }),
  send: page.getByRole("button", { name: "Send" }),
  cancel: page.getByRole("button", { name: "Cancel" }),
  body: page.getByRole("textbox", { name: "Request Body" }),
  add: page.getByRole("button", { name: "Add Header" }),
  name: (n: number) => page.getByRole("textbox", { name: `Header name ${n}` }),
  value: (n: number) => page.getByRole("textbox", { name: `Header value ${n}` }),
  remove: (n: number) => page.getByRole("button", { name: `Remove header ${n}` }),
  follow: page.getByRole("checkbox", { name: "Follow redirects" }),
  timeout: page.getByRole("textbox", { name: "Timeout in seconds" }),
  status: page.getByRole("textbox", { name: "Status" }),
  responseBody: page.getByRole("textbox", { name: "Response Body" }),
  responseHeaders: page.getByRole("textbox", { name: "Response Headers" }),
  theme: page.getByRole("combobox", { name: "Select Theme" }),
});

export const expectNoViolations = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const found = violations.map(
    v => `${v.id}: ${v.nodes.map(n => n.html).join(" ")}`,
  );
  expect(found).toEqual([]);
};
