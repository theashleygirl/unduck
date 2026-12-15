// Rebuilds public/bangs.txt from DuckDuckGo's bang list plus scripts/custom-bangs.json.
// Run with `pnpm sync-bangs`, then commit the result.
//
// Output: one `trigger\tdomain\turl` line per bang, with a newline before the first line and
// after the last one, so `\n${trigger}\t` finds any bang with a plain string search.
import { readFile, writeFile } from "node:fs/promises";

const DDG = "https://duckduckgo.com";

const response = await fetch(`${DDG}/bang.js`);
if (!response.ok) throw new Error(`bang.js: HTTP ${response.status}`);
const ddg = await response.json();
const custom = JSON.parse(await readFile(new URL("./custom-bangs.json", import.meta.url), "utf8"));

// Custom bangs go first and win over DuckDuckGo's. The rest are ordered by popularity (`r`),
// so the top of the file holds the bangs that vite.config.ts inlines into index.html.
const lines = new Map();
for (const [i, bang] of [...custom, ...ddg.sort((a, b) => b.r - a.r)].entries()) {
  let t, url, line;
  try {
    // Lookups are lowercase, so mixed-case triggers would be unreachable.
    t = bang.t.toLowerCase();
    // Some DuckDuckGo bangs are relative (`/x` to duckduckgo.com, `//x` to the scheme) and have no domain.
    url = bang.u.trim().replace(/^\/\//, "https://").replace(/^\/(?!\/)/, `${DDG}/`);
    // Parse every URL, so a bad one is caught even when the bang gives its own domain.
    const { hostname } = new URL(url);
    line = [t, bang.d || hostname, url].join("\t");
  } catch {}
  if (line && lines.has(t)) continue;
  // Only web URLs (a `javascript:` entry would run on our origin), and exactly three fields.
  if (!line || !/^https?:\/\//.test(url) || /\s/.test(t) || line.split(/[\t\n\r]/).length !== 3) {
    // A bad custom bang is our mistake, so stop. A bad DuckDuckGo bang must not block the sync.
    if (i < custom.length) throw new Error(`Bad bang: ${JSON.stringify(bang)}`);
    console.warn(`Skipped bad bang: ${JSON.stringify(bang)}`);
    continue;
  }
  lines.set(t, line);
}

await writeFile(new URL("../public/bangs.txt", import.meta.url), `\n${[...lines.values()].join("\n")}\n`);
console.log(`Wrote ${lines.size} bangs (${custom.length} custom).`);
