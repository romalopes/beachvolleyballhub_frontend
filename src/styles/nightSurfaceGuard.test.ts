import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Cross-cutting Night-theme surface guard.
 *
 * Scans every CSS file under src/ for the *genuine* Night defect: a light
 * neutral background (--slate-[0-4]00 / --sand-[0-4]00 / --white) paired with
 * theme-tracking text (--text-primary/secondary/muted) that turns light in the
 * Night theme — which renders as unreadable light-on-light.
 *
 * Exceptions left as primitives intentionally:
 *   - fixed-white weather share-card scope (re-pins Day tokens);
 *   - fixed-dark panels (slate-800/900/950 code/log viewers, tooltips);
 *   - self-consistent status/identity tints (teal/green/amber/blue chips).
 */
const root = resolve(process.cwd(), "src");

function cssFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...cssFiles(p));
    else if (name.endsWith(".css")) out.push(p);
  }
  return out;
}

const THEME_TEXT = /color:\s*var\(--(text-primary|text-secondary|text-muted)\)/;
const SELF_CONSISTENT =
  /color:\s*var\(--(teal|green|amber|blue|red|orange)-[5-9]00\)/;
const LIGHT_BG = /background(?:-color)?:\s*var\(--(slate-[0-4]00|sand-[0-4]00|amber-[12]00|white)\)/;

/** Extract top-level rules: "sel { body }" — tolerant of comments/newlines. */
function rules(css: string): Array<{ sel: string; body: string }> {
  const out: Array<{ sel: string; body: string }> = [];
  let i = 0;
  const n = css.length;
  while (i < n) {
    const open = css.indexOf("{", i);
    if (open === -1) break;
    const close = css.indexOf("}", open);
    if (close === -1) break;
    // Walk back over the full selector (including comma-separated lines).
    let selStart = open;
    while (selStart > 0 && css[selStart - 1] !== "\n") selStart--;
    // Include blank/commented continuation lines that belong to this selector.
    while (selStart > 0) {
      const prev = css.lastIndexOf("\n", selStart - 1);
      const line = css.slice(prev + 1, selStart).trim();
      if (line.startsWith("/*") || line === "") break;
      if (line.endsWith(",") || line.includes(",")) {
        selStart = prev + 1;
        continue;
      }
      break;
    }
    const sel = css.slice(selStart, open).trim();
    const body = css.slice(open + 1, close);
    if (sel && !sel.startsWith("@") && !sel.startsWith("/*")) {
      out.push({ sel, body });
    }
    i = close + 1;
  }
  return out;
}

describe("Night theme — light surface + theme-text defect guard", () => {
  it("finds no unexcepted light-neutral background under theme-tracking text", () => {
    const failures: string[] = [];
    for (const file of cssFiles(root)) {
      const css = readFileSync(file, "utf8");
      // Any class that appears inside an explicit Night override is "Night-covered"
      // and therefore not a defect even if its Day base uses a light surface.
      const nightScoped = new Set<string>();
      let ni = 0;
      while (true) {
        const ns = css.indexOf('html[data-theme="night"]', ni);
        if (ns === -1) break;
        const ne = css.indexOf("}", ns);
        if (ne === -1) break;
        const chunk = css.slice(ns, ne);
        for (const m of chunk.matchAll(/\.([a-z][a-z0-9-]*)/g)) {
          nightScoped.add(`.${m[1]}`);
        }
        ni = ne + 1;
      }
      for (const { sel, body } of rules(css)) {
        const lightBg = LIGHT_BG.exec(body);
        if (!lightBg) continue;
        if (!THEME_TEXT.test(body)) continue;
        if (SELF_CONSISTENT.test(body)) continue;
        if (sel.includes(".weather-share-card")) continue;
        if (sel.includes(".weather-share-dialog__card")) continue;
        if (/slate-[89]00|slate-950/.test(lightBg[1])) continue;
        const firstClass = sel.match(/\.([a-z][a-z0-9-]*)/)?.[1];
        if (firstClass && nightScoped.has(`.${firstClass}`)) continue;
        const selClean = sel.split("\n").pop()!.trim();
        failures.push(
          `${file.split(/src[/\\]/)[1]} » ${selClean} » bg=${lightBg[1]}`,
        );
      }
    }
    expect(failures).toEqual([]);
  });
});
