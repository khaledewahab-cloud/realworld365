// The <script integrity="..."> hashes in index.template.html must match the exact
// three.min.js that npm installs, or browsers will refuse to load Three.js.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = path.resolve(import.meta.dirname, "../../..");
const html = fs.readFileSync(path.join(root, "packages/client/index.template.html"), "utf8");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "node_modules/three/package.json"), "utf8"));
const file = fs.readFileSync(path.join(root, "node_modules/three/build/three.min.js"));
const sri = "sha384-" + crypto.createHash("sha384").update(file).digest("base64");

describe("Three.js CDN integrity (SRI)", () => {
  const tags = [...html.matchAll(/src="(https:[^"]*three[^"]*)" integrity="([^"]+)"/g)];
  it("has a primary and a fallback CDN, both with integrity", () => {
    expect(tags.length).toBe(2);
    expect(html).not.toMatch(/<script src="https:[^"]*three[^"]*"><\/script>/);   // no unchecked copy
  });
  it("every CDN URL uses the installed version and its exact SRI hash", () => {
    for (const [, url, integrity] of tags) {
      expect(url).toContain(`three@${pkg.version}/build/three.min.js`);
      expect(integrity).toBe(sri);
    }
  });
});
