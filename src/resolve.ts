// Pure redirect logic. Bundled into the inline script in index.html, so keep it small.

/**
 * Finds a bang in a table made by scripts/sync-bangs.mjs: one `trigger\tdomain\turl` line
 * per bang, with a newline before the first line and after the last one.
 */
function findBang(table: string, trigger: string) {
  const start = table.indexOf(`\n${trigger}\t`);
  if (start === -1) return undefined;
  const [, domain, url] = table.slice(start + 1, table.indexOf("\n", start + 1)).split("\t");
  return { domain, url };
}

/**
 * Returns the URL that `query` redirects to.
 *
 * `table` is the full bang table, or only its first lines. With a partial table
 * (`isComplete` false), the result is `undefined` when the table cannot give the answer.
 */
export function resolveRedirect(query: string, defaultTrigger: string, table: string, isComplete: boolean) {
  // The first `!bang` that is a separate word. `Wacatac.B!ml` is not a bang.
  const match = query.match(/(?:^|\s)!(\S+)/);
  const bang = match && findBang(table, match[1].toLowerCase());
  if (match && !bang && !isComplete) return undefined;

  // An unknown bang stays in the query: `css !important` is a search for both words.
  const terms = bang ? (query.slice(0, match.index) + query.slice(match.index! + match[0].length)).trim() : query;
  const target = bang ?? findBang(table, defaultTrigger) ?? (isComplete ? findBang(table, "g") : undefined);
  if (!target) return undefined;

  // `!gh` alone opens github.com, not an empty search.
  // (A bang that puts the search in its domain has no site to open without one.)
  if (!terms && target.domain.includes("{{{s}}}")) return undefined;
  // Fill every placeholder. Keep `/` readable for formats like `!ghr t3dotgg/unduck`, but only
  // once the URL is past its host: `!tor evil.example/` must not be able to change the host.
  const encoded = encodeURIComponent(terms);
  const url = !terms
    ? `https://${target.domain}`
    : target.url.replace(/\{\{\{s\}\}\}/g, (_, offset: number, url: string) =>
        /^[a-z]+:\/\/[^/]*\//i.test(url.slice(0, offset)) ? encoded.replace(/%2F/g, "/") : encoded,
      );
  // A search in the domain (`!tor a b`) can make an invalid host, and `location.replace` would
  // throw. Give no answer for that or for a non-web URL, and let the caller fall back.
  try {
    return /^https?:$/.test(new URL(url).protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}
