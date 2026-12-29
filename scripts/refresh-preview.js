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
