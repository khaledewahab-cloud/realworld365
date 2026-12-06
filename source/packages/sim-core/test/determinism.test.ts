import { describe, it, expect } from "vitest";
import { World } from "@rw365/sim-core";
import { Rng } from "@rw365/shared";
import fs from "node:fs";
import path from "node:path";

describe("determinism", () => {
  it("same seed + same ticks => identical state hash", () => {
    const a = new World(42, 500), b = new World(42, 500);
    a.step(3000); b.step(3000);
    expect(a.hash()).toBe(b.hash());
  });
  it("different seed => different state", () => {
    const a = new World(1, 200), b = new World(2, 200);
    a.step(500); b.step(500);
    expect(a.hash()).not.toBe(b.hash());
  });
  it("stepping in chunks equals stepping at once", () => {
    const a = new World(7, 300), b = new World(7, 300);
    a.step(1440); for (let i = 0; i < 1440; i++) b.step(1);
    expect(a.hash()).toBe(b.hash());
  });
  it("RNG state save/restore resumes the same sequence", () => {
    const r = new Rng(9); for (let i = 0; i < 50; i++) r.next();
    const s = r.getState(); const expected = [r.next(), r.next(), r.next()];
    const r2 = new Rng(0); r2.setState(s);
    expect([r2.next(), r2.next(), r2.next()]).toEqual(expected);
  });
});

describe("sim-core purity (CLAUDE.md rules)", () => {
  it("contains no Date.now / Math.random / fs / network / AI API references", () => {
    const dir = path.resolve("packages/sim-core/src");
    const banned = [/Date\.now/, /Math\.random/, /new Date\(/, /performance\.now/, /from ["']node:/, /fetch\(/, /XMLHttpRequest/, /openai|anthropic/i];
    for (const f of fs.readdirSync(dir)) {
      const src = fs.readFileSync(path.join(dir, f), "utf8");
      for (const re of banned) expect(re.test(src), `${f} matches ${re}`).toBe(false);
    }
  });
});
