interface Fetcher {
  fetch(request: Request): Promise<Response>;
}
interface Env {
  ASSETS: Fetcher;
  CONTENT?: Fetcher;
}

const publicPath =
  /^\/api\/public\/v1\/(?:version|articles(?:\/[a-z0-9][a-z0-9-]*)?|pages\/(?:about|author-guidelines|site-copy)|editorial-board|publication|issues|assets\/[0-9a-f-]+\/file|legacy-file)$/;
function failure(status: number, code: string) {
  return Response.json(
    {
      error: { code, message: "Published content is temporarily unavailable." },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url),
      path = url.pathname;
    const legacyArticle =
      path === "/api/articles" ||
      /^\/api\/articles\/[a-z0-9][a-z0-9-]*$/.test(path);
    const file = /^\/papers\/[a-zA-Z0-9_.-]+\.pdf$/.test(path);
    if (publicPath.test(path) || file || legacyArticle) {
      if (!["GET", "HEAD"].includes(request.method))
        return failure(405, "METHOD_NOT_ALLOWED");
      if (!env.CONTENT) return failure(503, "CONTENT_NOT_CONFIGURED");
      let target = path + url.search;
      if (legacyArticle) {
        target = path.replace("/api/articles", "/api/public/v1/articles");
        if (path === "/api/articles")
          target +=
            "?pageSize=" +
            Math.min(
              100,
              Math.max(1, Number(url.searchParams.get("limit")) || 12),
            );
      }
      const headers = new Headers({
        Accept: request.headers.get("Accept") || "*/*",
      });
      for (const name of ["range", "if-range", "if-none-match"])
        if (request.headers.has(name))
          headers.set(name, request.headers.get(name)!);
      try {
        const upstream = await env.CONTENT.fetch(
          new Request("https://content.internal" + target, {
            method: request.method,
            headers,
          }),
        );
        if (legacyArticle && upstream.ok && request.method === "GET") {
          const json = (await upstream.json()) as any;
          const flat = (a: any) => ({
            slug: a.slug,
            ...Object.fromEntries(
              ["title", "author", "abstract", "category"].flatMap((k) =>
                ["zh", "en"].map((l) => [
                  k + l[0].toUpperCase() + l.slice(1),
                  a.payload[k][l],
                ]),
              ),
            ),
            publishedAt: a.payload.publishedAt,
            pdfUrl: a.legacyPdfUrl || a.pdfUrl,
            doiUrl: a.payload.doiUrl,
            issueLabelZh: a.issueLabel?.zh,
            issueLabelEn: a.issueLabel?.en,
          });
          return Response.json(
            path === "/api/articles"
              ? { articles: json.data.map(flat) }
              : { article: flat(json.data) },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
        const output = new Headers(upstream.headers);
        output.delete("set-cookie");
        output.set("Cache-Control", "no-store");
        output.set("X-Content-Type-Options", "nosniff");
        return new Response(upstream.body, {
          status: upstream.status,
          headers: output,
        });
      } catch {
        return failure(503, "CONTENT_UNAVAILABLE");
      }
    }
    if (path.startsWith("/api/") || path === "/articles.json")
      return failure(404, "NOT_FOUND");
    if (!["GET", "HEAD"].includes(request.method))
      return failure(405, "METHOD_NOT_ALLOWED");
    const assetUrl = new URL(request.url);
    if (path === "/") assetUrl.pathname = "/index.html";
    else if (
      [
        "/index",
        "/editorial-board",
        "/author-guidelines",
        "/latest-articles",
        "/archives",
      ].includes(path)
    )
      assetUrl.pathname += ".html";
    return env.ASSETS.fetch(new Request(assetUrl, request));
  },
};
