import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * CSS structural guard.
 *
 * These are the three mistakes the token sweeps kept making, all of which the
 * bundler silently tolerates (it recovers from broken input), so nothing
 * downstream would ever fail:
 *
 *   1. Unbalanced braces. A dropped `}` leaves a rule unterminated and swallows
 *      every following selector into its declaration block.
 *   2. `--focus-ring` as a box-shadow halo. It resolves to an *opaque*
 *      amber-500/400, so as a spread shadow it reads as a harsh solid block.
 *      The halo token is `--accent-soft`; the focus-ring stays on the border.
 *   3. A `:hover` background identical to the resting background, which
 *      silently deletes the hover affordance.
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

/** Blank out comment bodies (keeping newlines) so they cannot fake structure. */
function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

/** Top-level rules: `sel { body }`, comment- and newline-tolerant. */
function rules(css: string): Array<{ sel: string; body: string }> {
  const out: Array<{ sel: string; body: string }> = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open === -1) break;
    const close = css.indexOf("}", open);
    if (close === -1) break;
    let selStart = open;
    while (selStart > 0 && css[selStart - 1] !== "\n") selStart--;
    while (selStart > 0) {
      const prev = css.lastIndexOf("\n", selStart - 1);
      const line = css.slice(prev + 1, selStart).trim();
      if (line.startsWith("/*") || line === "") break;
      if (line.includes(",")) {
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

/** Normalised `prop: value` pairs from a rule body, comments removed. */
function declarations(body: string): Map<string, string> {
  const out = new Map<string, string>();
  const clean = body.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const part of clean.split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim().replace(/\s+/g, " ");
    if (prop && value) out.set(prop, value);
  }
  return out;
}

describe("CSS structural integrity", () => {
  it("leaves every stylesheet brace-balanced", () => {
    const failures: string[] = [];
    for (const file of cssFiles(root)) {
      const css = stripComments(readFileSync(file, "utf8"));
      let depth = 0;
      let line = 1;
      let extraClosing = false;
      for (const c of css) {
        if (c === "\n") line += 1;
        else if (c === "{") depth += 1;
        else if (c === "}") {
          depth -= 1;
          if (depth < 0) {
            extraClosing = true;
            depth = 0;
          }
        }
      }
      if (depth !== 0 || extraClosing) {
        failures.push(
          `${file.split(/src[/\\]/)[1]} — unterminated depth=${depth}` +
            (extraClosing ? ", stray closing brace" : ""),
        );
      }
    }
    expect(failures).toEqual([]);
  });

  it("never uses the opaque --focus-ring as a box-shadow halo", () => {
    const failures: string[] = [];
    // `outline`/`border` on --focus-ring are correct; only the spread shadow is not.
    const halo = /box-shadow:\s*[^;]*var\(--focus-ring\)/;
    for (const file of cssFiles(root)) {
      const css = stripComments(readFileSync(file, "utf8"));
      for (const { sel, body } of rules(css)) {
        if (!halo.test(body)) continue;
        const selClean = sel.split("\n").pop()!.trim();
        failures.push(
          `${file.split(/src[/\\]/)[1]} » ${selClean} — halo should be --accent-soft`,
        );
      }
    }
    expect(failures).toEqual([]);
  });

  it("has no :hover rules that change nothing at all", () => {
    const failures: string[] = [];
    for (const file of cssFiles(root)) {
      const css = stripComments(readFileSync(file, "utf8"));
      const all = rules(css);
      const rest = new Map<string, Map<string, string>>();
      for (const { sel, body } of all) {
        if (/:(hover|focus|active|selected|disabled)/.test(sel)) continue;
        // Merge rather than overwrite: the same selector is frequently
        // redeclared inside a media query, and a later block without
        // `background` must not erase the base fill.
        const key = sel.trim();
        const merged = rest.get(key) ?? new Map<string, string>();
        for (const [prop, value] of declarations(body)) merged.set(prop, value);
        rest.set(key, merged);
      }
      for (const { sel, body } of all) {
        if (!/:hover/.test(sel)) continue;
        const hoverDecls = declarations(body);
        // Only a hover whose every declaration is byte-identical to the resting
        // rule is dead. One that tweaks colour/border still gives feedback.
        for (const leg of sel.split(",")) {
          const base = leg.replace(/:hover\b/g, "").trim();
          const resting = rest.get(base);
          if (!resting || resting.size === 0) continue;
          // hoverDecls is a Map — Object.entries/keys would silently yield []
          // and make every comparison vacuously "not identical".
          if (hoverDecls.size === 0) continue;
          let allSame = true;
          for (const [prop, value] of hoverDecls) {
            if (resting.get(prop) !== value) allSame = false;
          }
          if (!allSame) continue;
          failures.push(
            `${file.split(/src[/\\]/)[1]} » ${leg.trim()} — no change from resting`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });
});