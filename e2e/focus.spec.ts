import { expect, test } from "@playwright/test";
import { buyTestAccessToken, startApp } from "./helpers";

test("every button reached by Tab has a themed focus ring", async ({
  page,
  baseURL,
}) => {
  const token = await buyTestAccessToken(baseURL!);
  await startApp(page, { theme: "night", token, path: "/login" });

  // `el.focus()` does NOT match :focus-visible — the heuristic requires
  // keyboard-like interaction. Reading the ring that way measures the unfocused
  // state and reports false negatives. Tab is the only honest way in.
  const results: Array<{ cls: string; outlineStyle: string; color: string }> = [];
  const seen = new Set<string>();

  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el.tagName !== "BUTTON") return null;
      const s = getComputedStyle(el);
      return {
        cls: String(el.className || "(no class)").split(" ")[0].slice(0, 34),
        outlineStyle: s.outlineStyle,
        color: s.outlineColor,
      };
    });
    if (info && !seen.has(info.cls)) {
      seen.add(info.cls);
      results.push(info);
    }
  }

  const unthemed = results.filter(
    (r) =>
      r.outlineStyle === "none" ||
      r.color.includes("0, 95, 204") ||
      r.color.includes("000000"),
  );
  console.log(
    "TOTAL:",
    results.length,
    "RINGS:",
    JSON.stringify(results),
    "UNTHEMED:",
    JSON.stringify(unthemed),
  );
  expect(unthemed).toEqual([]);
});