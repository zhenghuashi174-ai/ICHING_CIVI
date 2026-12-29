export const CACHE_KEY = "iching-civi.published.schema1";
export const CHECK_INTERVAL = 30000;
export function bindRefreshEvents(controller, windowTarget, documentTarget) {
  const focus = () => void controller.check("focus");
  const visible = () => {
    if (documentTarget.visibilityState === "visible")
      void controller.check("visibility");
  };
  const pageshow = () => void controller.check("pageshow");
  windowTarget.addEventListener("focus", focus);
  documentTarget.addEventListener("visibilitychange", visible);
  windowTarget.addEventListener("pageshow", pageshow);
  return () => {
    windowTarget.removeEventListener("focus", focus);
    documentTarget.removeEventListener("visibilitychange", visible);
    windowTarget.removeEventListener("pageshow", pageshow);
  };
}
const base = "/api/public/v1/";
const required = (value) => {
  if (!value) throw new Error("Invalid published snapshot");
};
const bilingual = (value) =>
  value && typeof value.zh === "string" && typeof value.en === "string";

export function validateSnapshot(snapshot) {
  required(
    snapshot?.schema === 1 &&
      Number.isSafeInteger(snapshot.publicVersion) &&
      snapshot.publicVersion > 0 &&
      typeof snapshot.releaseId === "string",
  );
  required(
    Array.isArray(snapshot.articles) &&
      Array.isArray(snapshot.issues) &&
      Array.isArray(snapshot.archiveArticles),
  );
  for (const collection of [snapshot.articles, snapshot.archiveArticles])
    for (const article of collection) {
      required(
        typeof article.id === "string" &&
          typeof article.slug === "string" &&
          article.payload,
      );
      for (const field of ["title", "author", "abstract", "category"])
        required(bilingual(article.payload[field]));
      const entry = article.payload.print;
      if (entry !== undefined) {
        if (entry?.kind === "foreword") {
          required(typeof entry.text === "string" && entry.text.trim());
        } else if (entry?.kind !== "contents") {
          required(
            ["research", "introduction", "letter", "classic"].includes(entry?.kind) &&
              Number.isSafeInteger(entry.firstPage) && entry.firstPage > 0 &&
              Number.isSafeInteger(entry.lastPage) && entry.lastPage >= entry.firstPage &&
              bilingual(entry.section) && bilingual(entry.tocTitle) && bilingual(entry.tocAuthor),
          );
        }
      }
      required(
        typeof article.pdfUrl === "string" &&
          typeof article.payload.showInLatest === "boolean",
      );
    }
  required(snapshot.articles.every((a) => a.payload.showInLatest));
  for (const issue of snapshot.issues)
    required(
      issue.payload &&
        bilingual(issue.payload.label) &&
        bilingual(issue.payload.archiveNotes) &&
        ["not_uploaded", "published"].includes(issue.payload.archiveState),
    );
  for (const key of ["about", "author-guidelines"]) {
    const page = snapshot.pages?.[key];
    if (page) {
      required(Array.isArray(page.payload?.sections));
      for (const section of page.payload.sections) {
        required(bilingual(section.heading));
        for (const lang of ["zh", "en"]) {
          required(Array.isArray(section.blocks?.[lang]));
          for (const block of section.blocks[lang]) {
            required(
              ["paragraph", "list", "link", "image"].includes(block.type),
            );
            if (block.type === "list")
              required(
                Array.isArray(block.items) &&
                  block.items.every((i) => typeof i === "string"),
              );
            else if (block.type === "image")
              required(
                typeof block.imageUrl === "string" &&
                  typeof block.alt === "string",
              );
            else required(typeof block.text === "string");
          }
        }
      }
    }
  }
  if (snapshot.board) {
    required(Array.isArray(snapshot.board.payload?.groups));
    for (const group of snapshot.board.payload.groups) {
      required(bilingual(group.title) && Array.isArray(group.members));
      for (const m of group.members) required(bilingual(m.displayText));
    }
  }
  if (snapshot.publication)
    for (const field of [
      "frequency",
      "firstIssue",
      "languages",
      "publisher",
      "address",
      "fees",
      "disclaimer",
    ])
      required(bilingual(snapshot.publication.payload?.[field]));
  if (snapshot.copy)
    for (const key of ["topline", "footer"])
      required(bilingual(snapshot.copy.payload?.strings?.[key]));
  return snapshot;
}

export async function readPublished(fetcher, version) {
  const publicVersion = version.publicVersion,
    releaseId = version.releaseId;
  required(
    Number.isSafeInteger(publicVersion) &&
      publicVersion > 0 &&
      typeof releaseId === "string",
  );
  async function get(path, optional = false) {
    const response = await fetcher(
      base +
        path +
        (path.includes("?") ? "&" : "?") +
        "publicVersion=" +
        publicVersion,
      {
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.timeout(8000),
        headers: { Accept: "application/json" },
      },
    );
    if (optional && response.status === 404) return null;
    if (!response.ok) throw new Error("Published content unavailable");
    const json = await response.json();
    required(
      json.publicVersion === publicVersion && json.releaseId === releaseId,
    );
    return json;
  }
  async function all(path) {
    const entries = [];
    for (let page = 1; page <= 1000; page++) {
      const result = await get(
        path + (path.includes("?") ? "&" : "?") + `page=${page}&pageSize=100`,
      );
      required(
        Array.isArray(result.data) &&
          Number.isSafeInteger(result.pagination?.total),
      );
      entries.push(...result.data);
      if (page * 100 >= result.pagination.total) return entries;
    }
    throw new Error("Published pagination limit exceeded");
  }
  const [articles, issues, about, guidelines, copy, board, publication] =
    await Promise.all([
      all("articles"),
      all("issues"),
      get("pages/about", true),
      get("pages/author-guidelines", true),
      get("pages/site-copy", true),
      get("editorial-board", true),
      get("publication", true),
    ]);
  const archiveArticles = (
    await Promise.all(
      issues
        .filter((i) => i.payload.archiveState === "published")
        .map((i) =>
          all("articles?view=archive&issueId=" + encodeURIComponent(i.id)),
        ),
    )
  ).flat();
  return validateSnapshot({
    schema: 1,
    publicVersion,
    releaseId,
    articles,
    issues,
    archiveArticles,
    pages: {
      about: about?.data || null,
      "author-guidelines": guidelines?.data || null,
    },
    copy: copy?.data || null,
    board: board?.data || null,
    publication: publication?.data || null,
  });
}

export function createContentController({ fetcher, storage, render, status }) {
  let current,
    activeCheck,
    queuedResume,
    timer;
  const resumeReasons = new Set(["focus", "visibility", "pageshow"]);
  async function read(trigger) {
    try {
      const response = await fetcher(base + "version", {
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.timeout(8000),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Version unavailable");
      const version = (await response.json()).data;
      if (
        current?.publicVersion === version.publicVersion &&
        current?.releaseId === version.releaseId
      ) {
        status({ state: "current", version: current.publicVersion, trigger });
        return;
      }
      const next = await readPublished(fetcher, version);
      render(next); // Build and validate all replacement DOM before committing it.
      current = next;
      try {
        storage?.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {}
      status({ state: "current", version: next.publicVersion, trigger });
    } catch {
      if (!current) {
        try {
          const cached = validateSnapshot(
            JSON.parse(storage?.getItem(CACHE_KEY) || "null"),
          );
          render(cached);
          current = cached;
        } catch {}
      }
      status({
        state: current ? "stale" : "unavailable",
        version: current?.publicVersion,
        trigger,
      });
    }
  }
  function check(trigger = "manual") {
    if (activeCheck) {
      // One follow-up serves a burst of resume events; interval ticks add no backlog.
      if (resumeReasons.has(trigger) && queuedResume === undefined)
        queuedResume = trigger;
      return activeCheck;
    }
    activeCheck = (async () => {
      let reason = trigger;
      do {
        await read(reason);
        reason = queuedResume;
        queuedResume = undefined;
      } while (reason !== undefined);
    })().finally(() => {
      activeCheck = undefined;
      queuedResume = undefined;
    });
    return activeCheck;
  }
  return {
    check,
    start() {
      void check("initial");
      timer = setInterval(() => {
        if (document.visibilityState === "visible") void check("interval");
      }, CHECK_INTERVAL);
    },
    stop() {
      clearInterval(timer);
      queuedResume = undefined;
    },
  };
}
