// Export a pinned public issue for the standalone GitHub Pages preview.
// Never read storage, credentials, drafts, articles.json, or unlisted PDFs.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { readPublished } from "../content-client.js";

const root = new URL("../", import.meta.url);
const version = Number(process.argv[2]);
const count = Number(process.argv[3]);
assert(Number.isSafeInteger(version) && version > 0 && Number.isSafeInteger(count) && count > 0,
  "Usage: node scripts/build-pages.mjs <published-version> <expected-count>");
const origin = "http://127.0.0.1:8017";
const output = new URL(".wrangler/pages-" + version + "/", root);
async function get(path, options) {
  assert(path.startsWith("/api/public/v1/"));
  const response = await fetch(origin + path, { ...options, redirect: "error" });
  assert(response.ok, path + " returned " + response.status);
  return response;
}
async function current() {
  const { data } = await (await get("/api/public/v1/version")).json();
  assert.equal(data.publicVersion, version);
  return data;
}
const pinned = await current();
const data = await readPublished(get, pinned);
assert.equal(data.articles.length, count);
assert.equal(new Set(data.articles.map(a => a.slug)).size, count);
assert.equal(data.issues.length, 1);
assert.equal(data.issues[0].payload.archiveState, "not_uploaded");
assert.equal(data.archiveArticles.length, 0);
assert(data.pages.about && data.pages["author-guidelines"] && data.board && data.copy && data.publication);
assert(!JSON.stringify(data.pages).includes('"type":"image"'), "Check page images before export");
const issue = data.issues[0];
const files = new Map();
const articles = [];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const seen = new Set();
for (const article of data.articles) {
  const { slug, payload, pdfUrl, issueLabel } = article;
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug));
  assert.equal(payload.issueId, issue.id);
  assert.equal(payload.latestOrder, articles.length);
  assert.match(pdfUrl, /^\/api\/public\/v1\/assets\/[a-f0-9-]+\/file$/);
  const response = await get(pdfUrl);
  assert.match(response.headers.get("content-type") || "", /^application\/pdf\b/);
  const pdf = Buffer.from(await response.arrayBuffer());
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  const sha = digest(pdf);
  assert(!seen.has(sha), "Duplicate PDF");
  seen.add(sha);
  const path = "papers/" + slug + ".pdf";
  files.set(path, pdf);
  const { title, author, abstract, category, publishedAt, doiUrl, print } = payload;
  articles.push({
    slug, issueLabel, pdfUrl: "/" + path,
    payload: { title, author, abstract, category, publishedAt, doiUrl, print, issueId: issue.key },
  });
}
assert.deepEqual(await current(), pinned);
const page = item => ({ payload: item.payload });
const snapshot = {
  publicVersion: version, articles, issues: [page(issue)], archiveArticles: [],
  pages: { about: page(data.pages.about), "author-guidelines": page(data.pages["author-guidelines"]) },
  board: page(data.board), publication: page(data.publication), copy: page(data.copy),
};

// Pages uses a dedicated, immutable module. The live worker's content client is unchanged.
const published = JSON.stringify(snapshot, (key, value) => key === "id" ? undefined : value, 2);
assert(!/\/api\/|[a-z]:[\\]/i.test(published));
const moduleText = [
  "// Generated from a single public release by scripts/build-pages.mjs.",
  "const snapshot = " + published + ";",
  "export function createContentController({ render, status }) {",
  "  return { start() {",
  "    render(snapshot);",
  '    status({state:"current", version:snapshot.publicVersion, trigger:"initial"});',
  "  }};",
  "}",
  "export function bindRefreshEvents() {}",
  "",
].join("\n");
const source = async name => (await readFile(new URL(name, root), "utf8")).replaceAll("\r\n", "\n");
const client = "issue-" + digest(moduleText).slice(0, 12) + ".js";
const js = (await source("site.js")).replace('"./content-client.js"', '"./' + client + '"')
  + "\n" + await source("scripts/refresh-preview.js");
assert(js.includes(client));
const css = await source("site.css");
files.set(client, moduleText);
files.set("site.js", js);
files.set("site.css", css);
files.set("hero-stars.webp", await readFile(new URL("hero-stars.webp", root)));
files.set(".nojekyll", "");
const names = ["index", "author-guidelines", "editorial-board", "latest-articles", "archives"];
const documents = await Promise.all(names.map(name => source(name + ".html")));
// Keep the QR entry and all five HTML routes on the same cache key, including
// when only an HTML template (e.g. the English editorial) has changed.
const revision = digest(JSON.stringify([digest(js), digest(css), ...documents])).slice(0, 12);
for (const [index, name] of names.entries()) {
  const html = documents[index]
    .replace("<head>", '<head>\n    <meta name="robots" content="noindex,nofollow,noarchive" />')
    .replace(/site\.css\?v=[\w-]+/, "site.css?v=" + digest(css).slice(0, 12))
    .replace(/site\.js\?v=[\w-]+/, "site.js?v=" + digest(js).slice(0, 12))
    .replace(/href="([\w-]+)\.html"/g, (link, pageName) =>
      names.includes(pageName) ? 'href="' + pageName + '.html?v=' + revision + '"' : link);
  assert(html.includes('name="robots"') && html.includes(digest(js).slice(0, 12)));
  assert(html.includes('href="latest-articles.html?v=' + revision + '"'));
  files.set(name + ".html", html);
}
await mkdir(new URL(".wrangler/", root), { recursive: true });
await mkdir(output); // A previous export must never contribute stale files.
await mkdir(new URL("papers/", output));
for (const [name, content] of files) await writeFile(new URL(name, output), content);
console.log("Exported", count, "PDFs and", files.size - count, "site files to", fileURLToPath(output));
console.log("Journal QR entry: latest-articles.html?v=" + revision + "&lang=zh");
