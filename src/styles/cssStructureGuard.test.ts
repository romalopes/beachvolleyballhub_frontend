import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * CSS structural guard.
 *
 * These are the mistakes the token sweeps kept making, all of which the
 * bundler silently tolerates (it recovers from broken input), so nothing
 * downstream would ever fail:
 *
 *   1. Unbalanced braces. A dropped `}` leaves a rule unterminated and swallows
 *      every following selector into its declaration block.
 *   2. A declaration terminated with `.` instead of `;`. The browser drops the
 *      whole declaration silently — four were live in the `.friends-page`
 *      block (`pointer-events`, `transition`, a hover colour and a border).
 *   3. `--focus-ring` as a box-shadow halo. It resolves to an *opaque*
 *      amber-500/400, so as a spread shadow it reads as a harsh solid block.
 *      The halo token is `--accent-soft`; the focus-ring stays on the border.
 *   4. A `:hover` background identical to the resting background, which
 *      silently deletes the hover affordance.
 *   5. Light text on a light fill. `--white` on `--amber-500` measured 2.15:1,
 *      below even the 3:1 non-text bar, in *both* themes.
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

  it("terminates every declaration with a semicolon, never a stray period", () => {
    const failures: string[] = [];
    // A `prop: value.` on its own line is invalid CSS — the browser drops the
    // whole declaration. Multi-line values (gradients, shadows) legitimately
    // continue a line, so only flag a period that closes a `var()` or a
    // bare keyword/number.
    const stray = /([a-z-]+)\s*:\s*[^;{}]*?\b(var\(--[a-z0-9-]+\)|none|inherit|initial)\.\s*$/;
    for (const file of cssFiles(root)) {
      const css = readFileSync(file, "utf8");
      const lines = stripComments(css).split("\n");
      lines.forEach((text, i) => {
        const m = stray.exec(text);
        if (!m) return;
        failures.push(
          `${file.split(/src[/\\]/)[1]}:${i + 1} — "${text.trim()}"`,
        );
      });
    }
    expect(failures).toEqual([]);
  });

  it("uses theme-aware tokens for danger/warning text, not fixed dark primitives", () => {
    const failures: string[] = [];
    // Every primitive dark enough for Day collapses on Night's ocean-900:
    //   orange-900 1.55:1 · red-800 1.74:1 · red-700 2.24:1 · red-600 3.00:1
    // Only the flipping --danger / --warning tokens clear 4.5:1 in both themes.
    // Rules that declare their own light fill (--red-50/100 …) are exempt: the
    // fill stays light in Night, so dark text remains readable there.
    const darkPrimitive = /(?<![-\w])color:\s*var\(--(red|orange)-(600|700|800|900|950)\)/;
    const ownLightFill = /background(?:-color)?:\s*var\(--(red|orange|amber|green|blue|teal|sand)-(50|100|200)\)/;

    for (const file of cssFiles(root)) {
      const css = stripComments(readFileSync(file, "utf8"));
      const all = rules(css);

      // Classes painted by an explicit Night override are covered by that
      // override even when the base rule still names a dark primitive.
      const nightScoped = new Set<string>();
      for (const m of css.matchAll(/html\[data-theme="night"\][^{]*\{[^}]*\}/g)) {
        for (const c of m[0].matchAll(/\.([a-z][a-z0-9_-]*)/g)) {
          nightScoped.add(c[1]);
        }
      }

      // Classes whose own rule (or a sibling rule sharing the class) declares a
      // light fill stay readable in Night, because those fills are fixed
      // primitives that do not darken with the theme.
      const lightFillClass = new Set<string>();
      for (const { sel, body } of all) {
        if (!ownLightFill.test(body)) continue;
        for (const c of sel.matchAll(/\.([a-z][a-z0-9_-]*)/g)) {
          lightFillClass.add(c[1]);
        }
      }

      for (const { sel, body } of all) {
        if (!darkPrimitive.test(body)) continue;
        if (ownLightFill.test(body)) continue;
        // Documented exceptions: fixed-dark panels re-pin their own surface.
        if (/weather-share-card|weather-share-dialog__card/.test(sel)) continue;

        const classes = [...sel.matchAll(/\.([a-z][a-z0-9_-]*)/g)].map((m) => m[1]);
        // Covered if this class, or any class it nests under, has a light fill.
        const ancestorLit = classes.some((c) => lightFillClass.has(c));
        if (ancestorLit) continue;
        // Covered if a Night override re-pins this exact rule.
        const covered = classes.some((c) => nightScoped.has(c));
        if (covered) continue;

        const selClean = sel.split("\n").pop()!.trim();
        failures.push(`${file.split(/src[/\\]/)[1]} » ${selClean}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("never sets light text on a light amber fill", () => {
    const failures: string[] = [];
    // --amber-500 (#F59E0B) with --white is 2.15:1 — fails the 3:1 non-text
    // bar in both themes. Filled accent surfaces use --accent-strong +
    // --accent-contrast, which flips to dark text in Night.
    const lightFill = /background:\s*var\(--(amber-[345]00|white)\)/;
    const lightText = /(?<![-\w])color:\s*var\(--(white|ocean-[5-9]00)\)/;
    for (const file of cssFiles(root)) {
      const css = stripComments(readFileSync(file, "utf8"));
      for (const { sel, body } of rules(css)) {
        if (!lightFill.test(body)) continue;
        if (!lightText.test(body)) continue;
        // Fixed-dark panels and the fixed-white share card opt out deliberately.
        if (/weather-share-card|weather-share-dialog__card/.test(sel)) continue;
        const selClean = sel.split("\n").pop()!.trim();
        failures.push(`${file.split(/src[/\\]/)[1]} » ${selClean}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("keeps a global reduced-motion baseline", () => {
    // The app declares ~111 animation/transition properties and 13 keyframes.
    // Chasing each one is not viable, so the baseline collapses them
    // app-wide; the two narrow opt-outs (impersonation dot, social skeleton)
    // sit on top of it and cover only `animation-name`.
    const css = stripComments(
      readFileSync(resolve(process.cwd(), "src/index.css"), "utf8"),
    );
    const block = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*)/.exec(
      css,
    );
    expect(block, "index.css must contain a prefers-reduced-motion block").not.toBeNull();
    if (!block) return;

    const body = block[1];
    // Applied to everything, not a hand-picked list of selectors.
    expect(body).toMatch(/\*/);
    expect(body).toMatch(/\*::before/);
    // Duration AND loop count — a capped duration still lets an infinite
    // spinner loop thousands of times per second.
    expect(body).toMatch(/animation-duration:\s*[\d.]+m?s\s*!important/);
    expect(body).toMatch(/animation-iteration-count:\s*1\s*!important/);
    expect(body).toMatch(/transition-duration:\s*[\d.]+m?s\s*!important/);
    expect(body).toMatch(/scroll-behavior:\s*auto\s*!important/);
  });
});