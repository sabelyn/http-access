import type { Locator, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { expect, test, ui } from "./fixtures.ts";

const themes = {
  "Dark Theme": { page: "rgb(24, 24, 27)", text: 4.5 },
  "Light Theme": { page: "rgb(233, 232, 237)", text: 4.5 },
  "High Contrast Dark Theme": { page: "rgb(0, 0, 0)", text: 7 },
  "High Contrast Light Theme": { page: "rgb(255, 255, 255)", text: 7 },
};
type ThemeName = keyof typeof themes;

const systemSettings = {
  "Dark Theme": { colorScheme: "dark", contrast: "no-preference" },
  "Light Theme": { colorScheme: "light", contrast: "no-preference" },
  "High Contrast Dark Theme": { colorScheme: "dark", contrast: "more" },
  "High Contrast Light Theme": { colorScheme: "light", contrast: "more" },
} as const;

const opposite = {
  "Dark Theme": "High Contrast Light Theme",
  "Light Theme": "High Contrast Dark Theme",
  "High Contrast Dark Theme": "Light Theme",
  "High Contrast Light Theme": "Dark Theme",
} as const;

const names = Object.keys(themes) as ThemeName[];

const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

const variables = [
  ...new Set(
    readFileSync(
      new URL("../../client/src/themes.css", import.meta.url),
      "utf8",
    ).match(/--[\w-]+(?=:)/g),
  ),
];

const variableValues = (page: Page) =>
  page.evaluate(list => {
    const probe = document.createElement("div");
    document.body.append(probe);
    const values = list.map(name => {
      probe.style.cssText = name === "--control-border"
        ? `width: var(${name})`
        : `color: var(${name})`;
      const { color, width } = getComputedStyle(probe);
      return `${name} ${name === "--control-border" ? width : color}`;
    });
    probe.remove();
    return values;
  }, variables);

const contrastProblems = (page: Page, textMinimum: number) =>
  page.evaluate(minimum => {
    const parse = (color: string) => {
      const match = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(color);
      if (!match) {
        throw new Error(`Can't read the color ${color}`);
      }
      return match.slice(1).map(n => (n === undefined ? 1 : Number(n)));
    };
    const luminance = (color: string) => {
      const [r = 0, g = 0, b = 0] = parse(color).slice(0, 3).map(n => {
        const part = n / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [luminance(a), luminance(b)];
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    const backgroundOf = (element: Element | null): string => {
      if (!element) {
        throw new Error("Nothing has a background");
      }
      const color = getComputedStyle(element).backgroundColor;
      return parse(color)[3] === 0 ? backgroundOf(element.parentElement) : color;
    };

    const problems: string[] = [];
    let checks = 0;
    const check = (element: Element, what: string, a: string, b: string, least: number) => {
      checks++;
      const found = ratio(a, b);
      if (found < least) {
        const name = element.id || element.textContent || element.tagName;
        problems.push(`${what} of ${name}: ${a} on ${b} is ${found.toFixed(2)}`);
      }
    };
    const focused = document.activeElement as HTMLElement | null;

    for (const element of document.body.querySelectorAll<HTMLElement>("*")) {
      if (element.closest(".visually-hidden") || element.matches("option, script")) {
        continue;
      }
      const style = getComputedStyle(element);
      const own = backgroundOf(element);
      const behind = backgroundOf(element.parentElement);
      const isControl = element.matches("button, input, select, textarea");
      const hasText = [...element.childNodes].some(
        node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (isControl || hasText) {
        check(element, "text", style.color, own, minimum);
      }
      if (element.matches("a")) {
        check(element, "underline", style.textDecorationColor, behind, 3);
      }
      const isNative = style.appearance === "auto" && element.matches("input[type=checkbox]");
      if (isControl && !isNative) {
        for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
          if (parseFloat(style[`border${side}Width`]) < 1) {
            problems.push(`no border on ${element.id}`);
          }
          check(element, "border", style[`border${side}Color`], behind, 3);
        }
      }
      if (element.matches("input:checked")) {
        const tick = getComputedStyle(element, "::before");
        if (isNative === (tick.content !== "none")) {
          problems.push(isNative ? "tick over the native one" : "no tick");
        }
        if (!isNative) {
          check(element, "tick", tick.backgroundColor, own, 3);
        }
      }
      if (isControl || element.matches("a")) {
        element.focus();
        const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);
        if (outlineStyle === "none" || parseFloat(outlineWidth) < 2) {
          problems.push(`no outline on ${element.id || element.textContent}`);
        }
        check(element, "outline", outlineColor, behind, 3);
      }
    }
    focused?.focus();
    if (checks < 80) {
      problems.push(`only ${checks} checks ran`);
    }
    return problems;
  }, textMinimum);

const fillHeaders = async (page: Page) => {
  const all = ui(page);
  for (const [i, name] of ["Accept", "bad name"].entries()) {
    await all.add.press("Enter");
    await all.name(i + 1).fill(name);
    await all.value(i + 1).fill("x".repeat(80));
  }
};

const outcomes = [
  ["", "good"],
  ["/redirect", "moved"],
  ["/missing", "bad"],
] as const;

test.describe("themes", () => {
  for (const name of names) {
    const { page: color, text } = themes[name];

    for (const way of ["chosen", "from the system"] as const) {
      test(`${name} has enough contrast when ${way}`, async ({ page, target }) => {
        await page.emulateMedia(
          systemSettings[way === "chosen" ? opposite[name] : name],
        );
        await page.goto("/");
        const all = ui(page);
        if (way === "chosen") {
          await all.theme.selectOption(name);
        }
        expect(await background(page)).toBe(color);

        const expectContrast = async () =>
          expect(await contrastProblems(page, text)).toEqual([]);

        await expectContrast();
        await all.follow.check();
        await fillHeaders(page);
        await all.url.fill("localhost");
        await all.url.press("Enter");
        await expect(all.name(2)).toHaveAttribute("aria-invalid", "true");
        await expectContrast();
        for (const button of await page.getByRole("button").all()) {
          await button.hover();
          await expectContrast();
        }

        await all.name(2).fill("X-Other");
        await all.follow.uncheck();
        for (const [path, outcome] of outcomes) {
          await all.url.fill(target.url + path);
          await all.url.press("Enter");
          await expect(all.status).toHaveAttribute("data-outcome", outcome);
          await expectContrast();
        }
        await all.url.fill(`${target.url}/hang`);
        await all.url.press("Enter");
        await expect(all.cancel).toHaveAttribute("aria-disabled", "false");
        await all.cancel.hover();
        await expectContrast();
        await all.cancel.press("Enter");
        await expect(all.status).toHaveAttribute("data-outcome", "bad");
        await expectContrast();
      });
    }

    test(`${name} is the same either way`, async ({ page }) => {
      await page.emulateMedia(systemSettings[name]);
      await page.goto("/");
      const fromSystem = await variableValues(page);
      expect(fromSystem.length).toBeGreaterThan(10);
      await page.emulateMedia(systemSettings[opposite[name]]);
      await ui(page).theme.selectOption(name);
      await expect(page.locator("html")).toHaveAttribute("data-theme");
      expect(await variableValues(page)).toEqual(fromSystem);
    });

    test(`${name} is remembered`, async ({ page }) => {
      await page.emulateMedia(systemSettings[opposite[name]]);
      await page.goto("/");
      await ui(page).theme.selectOption(name);
      await page.reload();
      await expect(ui(page).theme.locator("option:checked")).toHaveText(name);
      expect(await background(page)).toBe(themes[name].page);
    });
  }

  test("start by matching the system, and keep up with it", async ({ page }) => {
    await page.goto("/");
    await expect(ui(page).theme.locator("option:checked")).toHaveText("Match System");
    for (const name of names) {
      await page.emulateMedia(systemSettings[name]);
      expect(await background(page)).toBe(themes[name].page);
    }
  });

  test("can go back to matching the system", async ({ page }) => {
    await page.emulateMedia(systemSettings["Light Theme"]);
    await page.goto("/");
    await ui(page).theme.selectOption("Dark Theme");
    expect(await background(page)).toBe(themes["Dark Theme"].page);
    await ui(page).theme.selectOption("Match System");
    expect(await background(page)).toBe(themes["Light Theme"].page);
    await page.reload();
    await expect(ui(page).theme.locator("option:checked")).toHaveText("Match System");
    expect(await background(page)).toBe(themes["Light Theme"].page);
  });

  test("are right before the app loads", async ({ page }) => {
    await page.emulateMedia(systemSettings["Light Theme"]);
    await page.goto("/");
    await ui(page).theme.selectOption("Dark Theme");
    await page.route("**/*.js", route => route.abort());
    await page.reload();
    await expect(page.locator("#root")).toBeEmpty();
    expect(await background(page)).toBe(themes["Dark Theme"].page);
  });

  test("match the system when the saved one is unknown", async ({ page }) => {
    await page.emulateMedia(systemSettings["High Contrast Dark Theme"]);
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("theme", "hc-mauve"));
    await page.reload();
    await expect(ui(page).theme.locator("option:checked")).toHaveText("Match System");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await background(page)).toBe(themes["High Contrast Dark Theme"].page);
    expect(await variableValues(page)).toContain("--control-border 2px");
  });

  test("work when nothing can be saved", async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", error => errors.push(error));
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Denied", "SecurityError");
        },
      });
    });
    await page.goto("/");
    await ui(page).theme.selectOption("Light Theme");
    expect(await background(page)).toBe(themes["Light Theme"].page);
    await ui(page).theme.selectOption("Match System");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(errors).toEqual([]);
  });

  test("don't change what was typed or announce anything", async ({ page, heard }) => {
    await page.goto("/");
    const all = ui(page);
    await all.url.fill("localhost");
    await all.theme.focus();
    await all.theme.selectOption("Light Theme");
    await expect(all.theme).toBeFocused();
    await expect(all.url).toHaveValue("localhost");
    expect(await heard()).toEqual([]);
  });
});

test.describe("Windows high contrast", () => {
  for (const choice of ["Match System", ...names]) {
    test(`uses the system's colors with ${choice}`, async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active" });
      await page.goto("/");
      const all = ui(page);
      await all.theme.selectOption(choice);
      await all.follow.check();
      await fillHeaders(page);
      await all.url.fill("localhost");
      await all.url.press("Enter");
      await expect(all.name(2)).toHaveCSS("border-top-style", "dashed");

      const system = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.cssText = "background: Canvas; color: GrayText";
        document.body.append(probe);
        const { backgroundColor, color } = getComputedStyle(probe);
        probe.remove();
        return { canvas: backgroundColor, gray: color };
      });
      expect(await background(page)).toBe(system.canvas);
      await expect(all.cancel).toHaveCSS("color", system.gray);
      await expect(all.cancel).toHaveCSS("border-top-color", system.gray);
      await expect(all.follow).toHaveCSS("appearance", "auto");
      expect(await contrastProblems(page, 4.5)).toEqual([]);
    });
  }
});

test.describe("layout", () => {
  const overflowing = (page: Page) =>
    page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const found = [...document.body.querySelectorAll("*")]
        .filter(e => !e.closest(".visually-hidden, option"))
        .filter(e => {
          const { left, right } = e.getBoundingClientRect();
          return left < 0 || right > width + 0.5;
        })
        .map(e => `${e.tagName} ${e.id || e.textContent}`);
      const { scrollWidth } = document.documentElement;
      return scrollWidth > width ? [...found, `page ${scrollWidth}`] : found;
    });

  const textSpacing = `* {
    line-height: 1.5 !important;
    letter-spacing: 0.12em !important;
    word-spacing: 0.16em !important;
  }`;

  for (const [what, width, css] of [
    ["at 320 pixels", 320, ""],
    ["at 320 pixels with extra text spacing", 320, textSpacing],
    ["at 640 pixels with doubled text", 640, "html { font-size: 212.5% !important; }"],
    ["at 800 pixels", 800, ""],
    ["at 960 pixels", 960, ""],
    ["at 1280 pixels", 1280, ""],
    ["at 2560 pixels", 2560, ""],
  ] as const) {
    for (const contrast of ["no-preference", "more"] as const) {
      test(`fits ${what} with contrast ${contrast}`, async ({ page, target }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.emulateMedia({ contrast });
        await page.goto("/");
        if (css) {
          await page.addStyleTag({ content: css });
        }
        const all = ui(page);
        expect(await overflowing(page)).toEqual([]);

        await fillHeaders(page);
        await all.name(2).fill("bad ".repeat(60) + "b".repeat(200));
        await all.url.fill("localhost");
        await all.url.press("Enter");
        await expect(page.locator("p.error")).toContainText("Invalid header name");
        expect(await overflowing(page)).toEqual([]);

        await all.name(2).fill("X-Other");
        await all.follow.check();
        for (const path of ["/redirect", "/long"]) {
          await all.url.fill(target.url + path);
          await all.url.press("Enter");
          await expect(all.status).toHaveValue(/^200 OK/);
          expect(await overflowing(page)).toEqual([]);
        }

        await all.url.fill(`http://${"a".repeat(60)}.${"b".repeat(60)}.invalid/`);
        await all.url.press("Enter");
        await expect(page.locator("p.error")).toBeVisible();
        expect(await overflowing(page)).toEqual([]);
      });
    }
  }

  const positions = async (page: Page) => {
    const box = async (name: string) =>
      (await page.getByRole("heading", { name, exact: true }).boundingBox())!;
    return { request: await box("Request"), response: await box("Response") };
  };

  test("is side by side on wide screens", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const { request, response } = await positions(page);
    expect(response.y).toBe(request.y);
    expect(response.x).toBeGreaterThan(request.x + request.width);
  });

  test("is stacked on small screens", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 800 });
    await page.goto("/");
    const { request, response } = await positions(page);
    expect(response.x).toBe(request.x);
    expect(response.y).toBeGreaterThan(request.y + 500);
  });

  for (const width of [320, 800, 1280]) {
    test(`gives controls enough room at ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await fillHeaders(page);
      const boxes = await page
        .locator("button, input, select, textarea")
        .evaluateAll(list =>
          list.map(e => ({
            id: e.id || e.textContent,
            text: e.matches("button") ? e.scrollWidth <= e.clientWidth : true,
            box: e.getBoundingClientRect().toJSON() as DOMRect,
          })),
        );
      for (const [i, a] of boxes.entries()) {
        expect(a.text, `${a.id} is cut off`).toBe(true);
        expect(a.box.height, `height of ${a.id}`).toBeGreaterThanOrEqual(24);
        expect(a.box.width, `width of ${a.id}`).toBeGreaterThanOrEqual(24);
        for (const b of boxes.slice(i + 1)) {
          const overlap =
            a.box.left < b.box.right &&
            b.box.left < a.box.right &&
            a.box.top < b.box.bottom &&
            b.box.top < a.box.bottom;
          expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false);
        }
      }
    });
  }

  for (const width of [320, 800, 1280]) {
    test(`gives fields enough width at ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await fillHeaders(page);
      const all = ui(page);
      const widthOf = async (field: Locator) => (await field.boundingBox())!.width;
      for (const [field, least] of [
        [all.theme, 240],
        [all.method, 110],
        [all.url, 280],
        [all.name(1), 160],
        [all.value(1), 160],
        [all.status, 280],
      ] as const) {
        expect(await widthOf(field)).toBeGreaterThanOrEqual(least);
      }
      for (const field of [all.url, all.body, all.status, all.responseBody, all.responseHeaders]) {
        const share = await field.evaluate(
          e => e.getBoundingClientRect().width / e.parentElement!.getBoundingClientRect().width,
        );
        expect(share).toBeCloseTo(1);
      }
    });
  }

  test("only uses its own files", async ({ page, baseURL }) => {
    const requests: string[] = [];
    page.on("request", request => requests.push(request.url()));
    await page.goto("/", { waitUntil: "networkidle" });
    expect(requests.some(url => url.endsWith(".woff2"))).toBe(true);
    expect(requests.filter(url => !url.startsWith(`${baseURL}/`) && !url.startsWith("data:"))).toEqual([]);
  });
});
