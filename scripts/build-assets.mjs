import { mkdir, copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = new URL("../", import.meta.url),
  output = new URL(".wrangler/public/", root);
await mkdir(output, { recursive: true });
// Explicit allowlist: never publish source/config, Git metadata, seeds, or private files.
const allowed = [
  "index.html",
  "editorial-board.html",
  "author-guidelines.html",
  "latest-articles.html",
  "archives.html",
  "site.css",
  "site.js",
  "content-client.js",
];
for (const existing of await readdir(output))
  if (!allowed.includes(existing))
    throw new Error(
      "Unrecognized file in public output; inspect it before building.",
    );
// The local preview serves only the eight files above. Bundle the artwork with its stylesheet.
const sky = await readFile(new URL("hero-stars.webp", root), "base64");
for (const file of allowed) {
  const source = new URL(file, root);
  const destination = new URL(file, output);
  if (file === "site.css") {
    const css = await readFile(source, "utf8");
    const embedded = css.replace('url("hero-stars.webp")', 'url("data:image/webp;base64,' + sky + '")');
    await writeFile(destination, embedded);
  } else {
    await copyFile(source, destination);
  }
}
console.log("Prepared 8 public assets in " + fileURLToPath(output));
