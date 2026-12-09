import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const feelCssPath = path.resolve(import.meta.dirname, "../src/feel/feel.css");
const feelCss = readFileSync(feelCssPath, "utf8");

function extractBlock(css: string, headerPattern: RegExp): string {
  const m = headerPattern.exec(css);
  if (!m || m.index === undefined) return "";
  let depth = 0;
  let started = false;
  let end = m.index;
  for (let i = m.index; i < css.length; i++) {
    const ch = css[i];
    if (ch === "{") {
      depth++;
      started = true;
    } else if (ch === "}") {
      depth--;
      if (started && depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  return css.slice(m.index, end);
}

describe("feel.css fixed-positioning safety", () => {
  it("feel-phase-in / feel-phase-out must not use transform, filter, perspective, or will-change", () => {
    const blocks = [
      extractBlock(feelCss, /\.feel-phase-in\s*\{/),
      extractBlock(feelCss, /\.feel-phase-out\s*\{/),
      extractBlock(feelCss, /@keyframes\s+feel-phase-in\s*\{/),
      extractBlock(feelCss, /@keyframes\s+feel-phase-out\s*\{/),
    ];
    for (const block of blocks) {
      expect(block.length).toBeGreaterThan(0);
      expect(block).not.toMatch(/\b(transform|filter|perspective|will-change)\b/);
    }
  });

  it("non-toast feel animations with transform must not use fill-mode both or forwards", () => {
    const classes = [
      /\.feel-shake\s*\{/,
      /\.feel-pop-good\s*\{/,
      /\.feel-stagger\s*>\s*\*,[\s\S]*?\.feel-stagger-item\s*\{/,
      /\.feel-card-move\s*\{/,
      /\.feel-win-celebrate\s*\{/,
    ];
    for (const re of classes) {
      const block = extractBlock(feelCss, re);
      expect(block.length).toBeGreaterThan(0);
      expect(block).not.toMatch(/animation[^;]*\b(both|forwards)\b/);
    }
  });
});
