import {
  createContentController,
  bindRefreshEvents,
} from "./issue-ef7efc348651.js";

(function () {
  const body = document.body;
  const html = document.documentElement;
  const langSwitch = document.getElementById("lang-switch");
  const titleText = {
    zh: body.dataset.titleZh || document.title,
    en: body.dataset.titleEn || document.title,
  };
  const articleGrid = document.querySelector(".js-article-grid");
  const articleStatus = document.querySelector("[data-article-status]");
  const archiveDirectory = document.querySelector(".js-archive-directory");
  const archiveStatus = document.querySelector("[data-archive-status]");

  const articleMessages = {
    loading: {
      zh: "正在加载最新文章……",
      en: "Loading latest articles...",
    },
    empty: {
      zh: "当前尚无已发布文章。",
      en: "No published articles are available at the moment.",
    },
    error: {
      zh: "最新文章暂时无法显示，请稍后再试。",
      en: "Latest articles are temporarily unavailable. Please try again later.",
    },
  };
  const archiveMessages = {
    loading: {
      zh: "正在加载第一卷目录……",
      en: "Loading the Volume 1 table of contents...",
    },
    empty: {
      zh: "第一卷目录暂未发布。",
      en: "The Volume 1 table of contents has not been published yet.",
    },
    error: {
      zh: "第一卷目录暂时无法显示，请稍后再试。",
      en: "The Volume 1 table of contents is temporarily unavailable. Please try again later.",
    },
  };

  function appendLangSpans(parent, zh, en) {
    const zhSpan = document.createElement("span");
    zhSpan.className = "lang-zh";
    zhSpan.textContent = zh;

    const enSpan = document.createElement("span");
    enSpan.className = "lang-en";
    enSpan.textContent = en;

    parent.append(zhSpan, enSpan);
  }

  function setStatusMessage(node, message, isError) {
    if (!node) {
      return;
    }

    node.classList.toggle("is-error", Boolean(isError));
    node.replaceChildren();
    appendLangSpans(node, message.zh, message.en);
  }

  function setArticleStatusMessage(message, isError) {
    setStatusMessage(articleStatus, message, isError);
  }

  function setArchiveStatusMessage(message, isError) {
    setStatusMessage(archiveStatus, message, isError);
  }

  function normalizeLang(value) {
    return value === "zh" ? "zh" : "en";
  }

  function getInitialLanguage() {
    const params = new URLSearchParams(window.location.search);
    return normalizeLang(params.get("lang"));
  }

  function isJournalPageLink(link) {
    const href = link.getAttribute("href");

    if (!href || href.startsWith("#") || href.startsWith("mailto:")) {
      return false;
    }

    const url = new URL(href, window.location.href);
    const isSameOrigin = url.origin === window.location.origin;
    const isHtmlPage =
      url.pathname.endsWith(".html") ||
      url.pathname === "/" ||
      url.pathname === "";

    return isSameOrigin && isHtmlPage;
  }

  function updateInternalLinks(lang) {
    document.querySelectorAll("a[href]").forEach((link) => {
      if (!isJournalPageLink(link)) {
        return;
      }

      const url = new URL(link.getAttribute("href"), window.location.href);

      if (lang === "zh") {
        url.searchParams.set("lang", "zh");
      } else {
        url.searchParams.delete("lang");
      }

      link.setAttribute("href", `${url.pathname}${url.search}${url.hash}`);
    });
  }

  function updateCurrentUrl(lang) {
    const url = new URL(window.location.href);

    if (lang === "zh") {
      url.searchParams.set("lang", "zh");
    } else {
      url.searchParams.delete("lang");
    }

    window.history.replaceState(
      {},
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }

  function formatArticleDate(value, locale) {
    if (!value) {
      return "";
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(date);
  }

  function excerptText(value, maxLength) {
    const text = String(value || "").trim();

    if (!text || text.length <= maxLength) {
      return text;
    }

    return `${text.slice(0, maxLength).trimEnd()}...`;
  }

  function createPillLink(labelZh, labelEn, href) {
    const element = href
      ? document.createElement("a")
      : document.createElement("span");
    element.className = "pill-link";

    if (href) {
      const parsed = new URL(href, location.origin);
      if (
        parsed.username ||
        parsed.password ||
        !["https:", location.protocol].includes(parsed.protocol) ||
        (parsed.protocol !== "https:" && parsed.origin !== location.origin)
      )
        throw new Error("Invalid published link");
      element.href = href;
      element.target = "_blank";
      element.rel = "noreferrer";
    } else {
      element.classList.add("is-disabled");
    }

    appendLangSpans(element, labelZh, labelEn);
    return element;
  }

  function createStateCard(titleZh, titleEn, copyZh, copyEn) {
    const card = document.createElement("article");
    card.className = "article-card article-empty-card";

    const meta = document.createElement("span");
    meta.className = "article-meta";
    appendLangSpans(meta, "Publishing Queue", "Publishing Queue");

    const title = document.createElement("h3");
    appendLangSpans(title, titleZh, titleEn);

    const copy = document.createElement("p");
    appendLangSpans(copy, copyZh, copyEn);

    const actions = document.createElement("div");
    actions.className = "article-actions";
    actions.append(
      createPillLink("刊载通知", "Publication Notice", ""),
      createPillLink("卷册目录", "Volume Listing", ""),
    );

    card.append(meta, title, copy, actions);
    return card;
  }

  function createArchiveStateCard(titleZh, titleEn, copyZh, copyEn) {
    const card = document.createElement("article");
    card.className = "archive-entry archive-entry-empty";

    const body = document.createElement("div");
    body.className = "archive-entry-body";

    const meta = document.createElement("p");
    meta.className = "archive-entry-meta";
    appendLangSpans(meta, "Volume 1", "Volume 1");

    const title = document.createElement("h3");
    title.className = "archive-entry-title";
    appendLangSpans(title, titleZh, titleEn);

    const copy = document.createElement("p");
    copy.className = "archive-entry-summary";
    appendLangSpans(copy, copyZh, copyEn);

    const actions = document.createElement("div");
    actions.className = "archive-entry-actions";
    actions.append(
      createPillLink("卷册说明", "Volume Overview", ""),
      createPillLink("作者指南", "Author Guidelines", "author-guidelines.html"),
    );

    body.append(meta, title, copy, actions);
    card.append(body);
    return card;
  }

  function renderContents(issueId, articles) {
    const contents = node("div", "issue-contents");
    let group, section;
    for (const item of articles) {
      const entry = item.print;
      if (item.issueId !== issueId || !entry?.firstPage) continue;
      // Use the printed index's own headings, titles and credits.
      if (!section || section.zh !== entry.section.zh || section.en !== entry.section.en) {
        section = entry.section;
        group = node("section", "contents-group");
        group.append(localized("h4", section));
        contents.append(group);
      }
      const row = node("a", "contents-row");
      row.href = "#article-" + item.slug;
      const label = localized("span", entry.tocTitle, "contents-title");
      if (entry.tocAuthor.zh || entry.tocAuthor.en)
        label.append(localized("small", entry.tocAuthor));
      const page = node("span", "contents-page");
      page.textContent = entry.firstPage;
      row.append(label, page);
      group.append(row);
    }
    return contents;
  }

  function renderFrontMatter(card, article, articles) {
    const { print, issueId, titleZh, titleEn } = article;
    card.classList.add("front-matter", print.kind);
    if (print.kind === "contents") {
      card.append(localized("h3", { zh: titleZh, en: titleEn }), renderContents(issueId, articles));
      return;
    }

    // The supplied English edition belongs only to its matching published foreword.
    const english = document.getElementById("foreword-" + article.slug + "-en");
    const title = node("h3");
    if (english) appendLangSpans(title, titleZh, english.dataset.title);
    else title.textContent = titleZh;
    const text = node("div", "foreword-text");
    text.lang = "zh-Hant";
    for (const part of print.text.split(/\n\n+/)) {
      const paragraph = node("p");
      paragraph.textContent = part;
      text.append(paragraph);
    }
    card.append(title, text);
    if (english) {
      text.classList.add("lang-zh");
      const translation = node("div", "foreword-text lang-en");
      translation.lang = "en";
      translation.append(english.content.cloneNode(true));
      card.append(translation);
    }
  }

  // Editorial notes are separate from the authors' abstracts. Only a published
  // card with the matching slug and no abstract can display a note.
  const readingNotes = new Map([
    ["leibniz-bouvet-introduction", {
      zh: "萊布尼茨追求一套通用的符號，白晉則從《易經》卦象探究數的規律。這篇導讀串起兩人往來的三封信，並交代本刊沿用 H、I、J 編號的緣由和校訂所據的英、法文本。",
      en: "Leibniz sought a universal system of symbols. Bouvet looked for patterns in the hexagrams of the Yijing. This introduction connects the three letters, explains their labels H, I and J, and identifies the English and French texts used to prepare this edition.",
    }],
    ["leibniz-to-bouvet-1701", {
      zh: "只用 0 和 1，如何寫出所有的自然數？萊布尼茨以「1 加 1 寫作 10」為例，向白晉演示二進制的進位規則。他還談到微積分的新進展，並請白晉代尋漢字字典和中文讀本的語法分析。",
      en: "How can two digits, 0 and 1, express every natural number? Leibniz shows Bouvet how carrying works in binary addition by writing 1 + 1 as 10. He also reports advances in calculus and asks for a Chinese dictionary and a grammatical analysis of a short Chinese text.",
    }],
    ["bouvet-to-leibniz-1701", {
      zh: "白晉在北京收到萊布尼茨的數表，提議把它延伸至 63，連同 0 恰好有六十四個數。他以陰爻、陽爻的逐層組合，說明從八卦到六十四卦的排列如何與數表相應。",
      en: "Writing from Beijing, Bouvet proposes extending Leibniz’s table to 63. Counting zero gives exactly sixty-four numbers. He shows how successive combinations of broken and unbroken lines lead from the eight trigrams to the sixty-four hexagrams and compares their order with the table.",
    }],
    ["leibniz-to-bouvet-1703", {
      zh: "面對白晉寄來的伏羲卦圖，萊布尼茨逐一辨認圓圖與方圖中的卦序，解釋從哪一爻讀起，才能看出二進制數的排列。他也建議分門別類地記錄中國工匠的技藝與各行業的專門用語。",
      en: "Reading the diagram of Fuxi that Bouvet sent him, Leibniz compares the circular and square arrangements of the hexagrams. He explains which line to read first to see the binary sequence. He also urges his correspondents to record the techniques and vocabulary of Chinese trades.",
    }],
    ["higher-law-introduction", {
      zh: "法律可以約束人民，誰來約束立法者？導讀從安提戈涅違抗王命的故事談起，循著《大憲章》、科克的普通法論述與洛克的自然權利學說，梳理科溫筆下「高級法」觀念的演變。",
      en: "If laws bind citizens, what binds lawmakers? Beginning with Antigone’s defiance of a royal decree, this guide follows Corwin’s account of higher law through Magna Carta, Edward Coke’s writings on the common law and John Locke’s theory of natural rights.",
    }],
    ["higher-law-background", {
      zh: "美國革命之後，一部成文憲法何以取代國王，成為最高權威？科溫追溯自然法與普通法的歷史，分析人民制定的憲法如何限制日常立法，以及個人如何藉由司法審查援引「高級法」來維護權利。",
      en: "How did a written constitution take the place of a king after the American Revolution? Corwin traces the history of natural law and common law to explain how a constitution enacted by the people limits legislatures and how judicial review lets individuals invoke higher law to defend their rights.",
    }],
  ]);

  function renderArticleCard(article, articles) {
    const card = document.createElement("article");
    card.className = "article-card";
    card.id = "article-" + article.slug;
    card.tabIndex = -1;

    const print = article.print;
    if (print?.kind === "foreword" || print?.kind === "contents") {
      renderFrontMatter(card, article, articles);
      return card;
    }

    const categoryZh = article.categoryZh || article.categoryEn || "研究论文";
    const categoryEn = article.categoryEn || article.categoryZh || "Article";
    const titleZh = article.titleZh || article.titleEn || "未命名文章";
    const titleEn = article.titleEn || article.titleZh || "Untitled Article";
    const abstractZh = article.abstractZh || article.abstractEn || "";
    const abstractEn = article.abstractEn || article.abstractZh || "";
    const authorZh = article.authorZh || article.authorEn || "";
    const authorEn = article.authorEn || article.authorZh || "";

    const meta = localized("div", { zh: categoryZh, en: categoryEn }, "article-meta");

    const title = document.createElement("h3");
    appendLangSpans(title, titleZh, titleEn);

    const actions = document.createElement("div");
    actions.className = "article-actions";
    actions.append(
      createPillLink(
        article.pdfUrl ? "查看 PDF" : "PDF 未提供",
        article.pdfUrl ? "View PDF" : "PDF Unavailable",
        article.pdfUrl || "",
      ),
    );

    if (article.doiUrl) {
      actions.append(createPillLink("DOI 链接", "DOI Link", article.doiUrl));
    }

    card.append(meta, title);
    if (authorZh || authorEn) {
      card.append(localized("p", { zh: authorZh, en: authorEn }, "article-byline"));
    }
    if (abstractZh || abstractEn) {
      const abstract = localized("p", { zh: abstractZh, en: abstractEn }, "article-abstract");
      abstract.id = card.id + "-abstract";
      const toggle = node("button", "abstract-toggle");
      toggle.type = "button";
      toggle.setAttribute("aria-controls", abstract.id);
      function setExpanded(expanded) {
        toggle.setAttribute("aria-expanded", String(expanded));
        abstract.classList.toggle("is-collapsed", !expanded);
        toggle.replaceChildren();
        appendLangSpans(toggle, expanded ? "收起摘要" : "展开摘要",
          expanded ? "Hide abstract" : "Show abstract");
      }
      setExpanded(false);
      toggle.addEventListener("click", () => {
        const expand = toggle.getAttribute("aria-expanded") === "false";
        setExpanded(expand);
        if (!expand && card.getBoundingClientRect().top < 0)
          card.scrollIntoView({ block: "start" });
      });
      actions.append(toggle);
      card.append(abstract);
    } else if (readingNotes.has(article.slug)) {
      const note = node("p", "article-note");
      note.append(
        localized("strong", { zh: "内容简介", en: "Overview" }),
        " ",
        localized("span", readingNotes.get(article.slug)),
      );
      card.append(note);
    }
    card.append(actions);
    return card;
  }

  function renderArchiveEntry(article, index) {
    const entry = document.createElement("article");
    entry.className = "archive-entry";

    const entryNumber = document.createElement("div");
    entryNumber.className = "archive-entry-number";
    entryNumber.textContent = String(index + 1).padStart(2, "0");

    const body = document.createElement("div");
    body.className = "archive-entry-body";

    const head = document.createElement("div");
    head.className = "archive-entry-head";

    const heading = document.createElement("div");

    const meta = document.createElement("p");
    meta.className = "archive-entry-meta";
    appendLangSpans(
      meta,
      `${article.categoryZh || article.categoryEn || "研究论文"} · ${article.issueLabelZh || article.issueLabelEn || "2026年第一卷"}`,
      `${article.categoryEn || article.categoryZh || "Research Article"} · ${article.issueLabelEn || article.issueLabelZh || "Volume 1 (2026)"}`,
    );

    const title = document.createElement("h3");
    title.className = "archive-entry-title";
    appendLangSpans(
      title,
      article.titleZh || article.titleEn || "未命名文章",
      article.titleEn || article.titleZh || "Untitled Article",
    );

    const byline = document.createElement("p");
    byline.className = "archive-entry-author";
    appendLangSpans(
      byline,
      article.authorZh || article.authorEn || "",
      article.authorEn || article.authorZh || "",
    );

    const dateLine = document.createElement("p");
    dateLine.className = "archive-entry-date";
    appendLangSpans(
      dateLine,
      formatArticleDate(article.publishedAt, "zh-CN"),
      formatArticleDate(article.publishedAt, "en-US"),
    );

    heading.append(meta, title);
    if (article.authorZh || article.authorEn) {
      heading.append(byline);
    }
    if (article.publishedAt) {
      heading.append(dateLine);
    }

    const actions = document.createElement("div");
    actions.className = "archive-entry-actions";
    actions.append(
      createPillLink(
        article.pdfUrl ? "查看 PDF" : "PDF 未提供",
        article.pdfUrl ? "View PDF" : "PDF Unavailable",
        article.pdfUrl || "",
      ),
    );

    const summary = document.createElement("p");
    summary.className = "archive-entry-summary";
    appendLangSpans(
      summary,
      excerptText(article.abstractZh || article.abstractEn || "", 240),
      excerptText(article.abstractEn || article.abstractZh || "", 240),
    );

    head.append(heading, actions);
    body.append(head, summary);
    entry.append(entryNumber, body);
    return entry;
  }

  const templateSidebar = document
    .querySelector(".journal-sidebar")
    ?.cloneNode(true);
  function node(tag, className) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    return element;
  }
  function localized(tag, value, className) {
    const element = node(tag, className);
    appendLangSpans(element, value?.zh || "", value?.en || "");
    return element;
  }
  function safeLink(raw, file = false) {
    const url = new URL(String(raw || ""), location.origin);
    if (url.username || url.password) throw new Error("Invalid content URL");
    if (file) {
      if (
        url.origin !== location.origin ||
        !/^\/(?:papers\/[a-zA-Z0-9_.-]+\.pdf|api\/public\/v1\/assets\/[0-9a-f-]+\/file)$/.test(
          url.pathname,
        )
      )
        throw new Error("Invalid content file");
      // Resolve the validated paper path under the site's own directory on Pages.
      if (url.pathname.startsWith("/papers/"))
        return new URL("." + url.pathname, import.meta.url).href;
    } else if (url.protocol !== "https:")
      throw new Error("Invalid external link");
    return url.href;
  }
  function blockSingle(block, lang) {
    let result;
    if (block.type === "list") {
      result = node(block.ordered ? "ol" : "ul", "detail-list");
      for (const text of block.items) {
        const li = node("li");
        li.textContent = text;
        result.append(li);
      }
    } else if (block.type === "image") {
      result = node("img", "content-image");
      result.src = safeLink(block.imageUrl, true);
      result.alt = block.alt;
      result.loading = "lazy";
    } else {
      result = node("p");
      if (block.type === "link") {
        const a = node("a");
        a.href = safeLink(block.href);
        a.rel = "noreferrer";
        a.textContent = block.text;
        result.append(a);
      } else result.textContent = block.text;
    }
    result.classList.add("lang-" + lang);
    return result;
  }
  function blockNodes(section) {
    const result = [];
    for (
      let i = 0;
      i < Math.max(section.blocks.zh.length, section.blocks.en.length);
      i++
    ) {
      const zh = section.blocks.zh[i],
        en = section.blocks.en[i];
      if (zh && en && zh.type === en.type && zh.type === "paragraph")
        result.push(localized("p", { zh: zh.text, en: en.text }));
      else if (
        zh &&
        en &&
        zh.type === "list" &&
        en.type === "list" &&
        zh.ordered === en.ordered
      ) {
        const list = node(zh.ordered ? "ol" : "ul", "detail-list");
        for (let j = 0; j < Math.max(zh.items.length, en.items.length); j++)
          list.append(
            localized("li", { zh: zh.items[j] || "", en: en.items[j] || "" }),
          );
        result.push(list);
      } else {
        if (zh) result.push(blockSingle(zh, "zh"));
        if (en) result.push(blockSingle(en, "en"));
      }
    }
    return result;
  }
  function articleDTO(article) {
    const p = article.payload;
    return {
      slug: article.slug,
      issueId: p.issueId,
      print: p.print,
      ...Object.fromEntries(
        ["title", "author", "abstract", "category"].flatMap((k) =>
          ["zh", "en"].map((l) => [
            k + l[0].toUpperCase() + l.slice(1),
            p[k][l],
          ]),
        ),
      ),
      publishedAt: p.publishedAt,
      doiUrl: p.doiUrl,
      pdfUrl: safeLink(article.legacyPdfUrl || article.pdfUrl, true),
      issueLabelZh: article.issueLabel?.zh || "",
      issueLabelEn: article.issueLabel?.en || "",
    };
  }
  function renderSnapshot(snapshot) {
    const changes = [];
    const replace = (selector, children) => {
      const target = document.querySelector(selector);
      if (target) changes.push(() => target.replaceChildren(...children));
    };
    if (html.dataset.contentPage === "about") {
      const about = snapshot.pages.about?.payload.sections || [];
      replace(
        ".journal-article",
        about.flatMap((section) => [
          localized("h2", section.heading),
          ...blockNodes(section),
        ]),
      );
      if (templateSidebar) {
        const sidebar = templateSidebar.cloneNode(true),
          p = snapshot.publication?.payload;
        if (p) {
          const dd = sidebar.querySelectorAll("dd");
          [p.frequency, p.firstIssue, p.languages].forEach((v, i) =>
            dd[i].replaceChildren(...localized("span", v).childNodes),
          );
          dd[3].textContent = p.printIssn;
          dd[4].textContent = p.onlineIssn;
          const panels = sidebar.querySelectorAll(".journal-panel"),
            ps = panels[1].querySelectorAll("p");
          ps[0].replaceChildren(...localized("span", p.publisher).childNodes);
          for (const lang of ["zh", "en"])
            ps[1].querySelectorAll(".lang-" + lang)[1].textContent =
              p.address[lang];
          const email = panels[1].querySelector('a[href^="mailto:"]');
          email.textContent = p.email;
          email.href = "mailto:" + p.email;
          panels[2]
            .querySelector("p")
            .replaceChildren(...localized("span", p.fees).childNodes);
          panels[3]
            .querySelector("p")
            .replaceChildren(...localized("span", p.disclaimer).childNodes);
          replace(".journal-sidebar", [...sidebar.childNodes]);
        } else replace(".journal-sidebar", []);
      }
    }
    if (html.dataset.contentPage === "author-guidelines") {
      replace(
        ".guideline-grid",
        (snapshot.pages["author-guidelines"]?.payload.sections || []).map(
          (section, i) => {
            const card = node("article", "guideline-card"),
              label = node("span", "mini-label");
            label.textContent = String(i + 1).padStart(2, "0");
            card.append(
              label,
              localized("h3", section.heading),
              ...blockNodes(section),
            );
            return card;
          },
        ),
      );
    }
    if (html.dataset.contentPage === "editorial-board") {
      replace(
        ".board-simple",
        (snapshot.board?.payload.groups || []).map((group) => {
          const section = node("section", "board-group"),
            ul = node("ul");
          for (const member of group.members)
            ul.append(localized("li", member.displayText));
          section.append(localized("h3", group.title), ul);
          return section;
        }),
      );
      const dd = document.querySelectorAll(".journal-meta-list dd"),
        p = snapshot.publication?.payload;
      if (p && dd.length >= 3)
        changes.push(() => {
          dd[1].replaceChildren(...localized("span", p.languages).childNodes);
          dd[2].replaceChildren(...localized("span", p.frequency).childNodes);
        });
    }
    if (articleGrid) {
      const articles = snapshot.articles.map(articleDTO);
      const cards = articles.map((article) => renderArticleCard(article, articles));
      if (articles[0]?.print?.kind === "foreword" && articles[1]?.print?.kind === "contents" &&
          articles[0].issueId === articles[1].issueId) {
        const opening = node("div", "issue-opening");
        opening.append(...cards.splice(0, 2));
        cards.unshift(opening);
      }
      if (!cards.length)
        cards.push(
          createStateCard(
            "暂未发布正式文章",
            "No Published Articles Yet",
            articleMessages.empty.zh,
            articleMessages.empty.en,
          ),
        );
      changes.push(() => {
        articleGrid.replaceChildren(...cards);
        articleStatus?.remove();
      });
    }
    if (html.dataset.contentPage === "archives") {
      const cards = snapshot.issues.map((issue) => {
        const p = issue.payload,
          card = node("article", "issue-card"),
          year = node("span", "archive-year");
        year.textContent = String(p.year);
        card.append(year, localized("h3", p.label));
        if (p.archiveState === "not_uploaded") {
          const actions = node("div", "issue-actions");
          actions.append(
            createPillLink("暂未上传档案", "No Archived Materials Yet", ""),
          );
          card.append(actions);
        } else {
          if (p.archiveNotes.zh.trim() || p.archiveNotes.en.trim())
            card.append(localized("p", p.archiveNotes));
          const directory = node("div", "archive-directory");
          snapshot.archiveArticles
            .filter((a) => a.payload.issueId === issue.id)
            .forEach((a, i) =>
              directory.append(renderArchiveEntry(articleDTO(a), i)),
            );
          card.append(directory);
        }
        return card;
      });
      replace(".archive-grid", cards);
    }
    replace(".footer-line", [
      ...localized(
        "span",
        snapshot.copy?.payload.strings.footer || { zh: "", en: "" },
      ).childNodes,
    ]);
    for (const change of changes) change();
    body.dataset.publicVersion = String(snapshot.publicVersion);
    body.dataset.publicUpdatedAt = new Date().toISOString();
    updateInternalLinks(body.dataset.lang);
  }
  const statusNode = node("p", "container content-sync-status");
  statusNode.setAttribute("role", "status");
  statusNode.hidden = true;
  document.querySelector("main")?.prepend(statusNode);
  const controller = createContentController({
    fetcher: fetch.bind(window),
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    render: renderSnapshot,
    status({ state, version, trigger }) {
      html.dataset.contentState = state;
      body.dataset.contentCheckSource = trigger;
      body.dataset.contentCheckedAt = new Date().toISOString();
      // Keep completed resume checks observable after the interval check runs.
      if (["focus", "visibility", "pageshow"].includes(trigger)) {
        const prefix = "contentResume" + trigger[0].toUpperCase() + trigger.slice(1);
        body.dataset[prefix + "CheckedAt"] = body.dataset.contentCheckedAt;
        body.dataset[prefix + "Version"] = String(version ?? "");
        body.dataset[prefix + "State"] = state;
      }
      statusNode.hidden = state === "current";
      if (state === "unavailable")
        setArticleStatusMessage(articleMessages.error, true);
      if (state === "stale")
        statusNode.replaceChildren(
          ...localized("span", {
            zh:
              "内容服务暂不可用，当前显示最近成功发布版本 v" +
              version +
              "。恢复连接后自动更新。",
            en:
              "Content service unavailable. Showing last confirmed published version v" +
              version +
              ". Updates resume when connected.",
          }).childNodes,
        );
      else if (state === "unavailable")
        statusNode.replaceChildren(
          ...localized("span", {
            zh: "内容暂时无法加载，请稍后刷新。",
            en: "Published content is temporarily unavailable. Please refresh later.",
          }).childNodes,
        );
    },
  });
  bindRefreshEvents(controller, window, document);

  function setLanguage(lang) {
    const nextLang = normalizeLang(lang);

    body.dataset.lang = nextLang;
    html.dataset.preferredLang = nextLang;
    html.lang = nextLang === "zh" ? "zh-CN" : "en";
    document.title = titleText[nextLang];
    updateInternalLinks(nextLang);
    updateCurrentUrl(nextLang);

    if (langSwitch) {
      langSwitch.textContent = nextLang === "zh" ? "EN" : "中文";
      langSwitch.setAttribute(
        "aria-label",
        nextLang === "zh" ? "Switch to English" : "切换到中文",
      );
    }
  }

  if (langSwitch) {
    langSwitch.addEventListener("click", () => {
      const nextLang = body.dataset.lang === "zh" ? "en" : "zh";
      setLanguage(nextLang);
    });
  }

  setLanguage(getInitialLanguage());
  controller.start();
})();

// Included only in the static preview. Replace the HTTP cache entries for the
// three previous journal QR destinations. Other sites share this Pages origin.
async function refreshJournalEntries() {
  if (document.documentElement.dataset.contentPage !== "latest-articles") return;
  const entry = document.querySelector(".nav-links a.is-current");
  const revision = entry && new URL(entry.href).searchParams.get("v");
  if (!revision || new URL(location.href).searchParams.get("v") !== revision) return;
  const key = "iching-civi.refreshed-preview";
  try {
    if (sessionStorage.getItem(key) === revision) return;
    const results = await Promise.all(["./", "./?lang=zh", "latest-articles.html?lang=zh"].map(
      url => fetch(new URL(url, import.meta.url), {
        cache: "reload", credentials: "omit", redirect: "error",
      }).then(async response => response.ok && (await response.text()).includes("?v=" + revision)),
    ));
    if (results.every(Boolean)) sessionStorage.setItem(key, revision);
  } catch {
    // Versioned links still work when refresh requests or storage are unavailable.
  }
}
window.addEventListener("load", refreshJournalEntries, { once: true });
