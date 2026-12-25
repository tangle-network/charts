// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { expect, it } from "vitest";

// A browser checks `svg:has(g:hover)` again for every svg of the page on every change, so sites
// refuse to ship one (Charts 4.0.74 stopped a site's build).
it("puts every :has() on a class or an attribute", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".css"));
  expect(files).toContain(join("react", "flow-comparison.css"));
  const bare: string[] = [];
  for (const file of files) {
    postcss.parse(readFileSync(join("src", file), "utf8")).walkRules(/:has\(/i, (rule) => {
      for (const selector of rule.selectors)
        for (const [, subject] of selector.matchAll(/([^\s>+~]*):has\(/gi))
          if (!/[.[]/.test(subject)) bare.push(`${file}: ${selector}`);
    });
  }
  expect(bare).toEqual([]);
});
