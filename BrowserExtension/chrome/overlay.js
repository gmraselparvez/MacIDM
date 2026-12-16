// "Download this video" button over videos, with an IDM-style quality menu.
// Runs in every frame, so embedded players (YouTube iframes etc.) get it too.
(() => {
  if (window.__macidmOverlay) return;
  // Only HTML pages: SVG/XML documents (e.g. badge images opened directly) can't host a shadow root.
  if (!(document.documentElement instanceof HTMLElement) || !document.contentType?.includes("html")) return;
  window.__macidmOverlay = true;
  const api = typeof browser !== "undefined" ? browser : chrome;

  // DRM streaming services: MacIDM won't download these, so don't offer.
  const DRM = ["netflix.com", "disneyplus.com", "hulu.com", "primevideo.com", "max.com", "hbomax.com",
    "peacocktv.com", "paramountplus.com", "tv.apple.com", "spotify.com", "crunchyroll.com", "hotstar.com"];
  const host = location.hostname;
  if (DRM.some((d) => host === d || host.endsWith("." + d))) return;

  // Pinterest: a "Download board" / "Download pin" button, plus ⌥⇧P. The button doesn't depend on any
  // shortcut (Chrome only binds suggested shortcuts on first install, and sites can swallow keys).
  if (window === top && /(^|\.)pinterest\.[a-z.]+$/i.test(host)) {
    const RESERVED = new Set(["", "pin", "search", "ideas", "today", "settings", "business", "explore", "videos", "_",
      "login", "signup", "about", "help", "news_hub", "categories", "topics", "shopping", "edit", "resource"]);
    // "pin" for /pin/<id>/, "board" for /<user>/<board>/, null elsewhere (home feed, search…).
    const pageKind = () => {
      const parts = location.pathname.split("/").filter(Boolean);
      if (parts[0] === "pin" && parts[1]) return "pin";
      if (parts.length >= 2 && !RESERVED.has(parts[0].toLowerCase()) && !parts[0].startsWith("_")) return "board";
      return null;
    };

    const pinHost = document.createElement("macidm-pinterest");
    const pinShadow = pinHost.attachShadow({ mode: "closed" });
    pinShadow.innerHTML = `<style>
      button { all: initial; position: fixed; right: 20px; bottom: 20px; z-index: 2147483646; display: none; align-items: center;
        gap: 8px; padding: 10px 16px; border-radius: 22px; cursor: pointer; background: rgb(22,110,240); color: #fff;
        font: 600 13px -apple-system, BlinkMacSystemFont, system-ui, sans-serif; box-shadow: 0 4px 18px rgba(0,0,0,.3); }
      button:hover { background: rgb(40,125,250); }
      button.busy { background: rgb(60,60,66); }
      svg { width: 16px; height: 16px; fill: none; stroke: #fff; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      kbd { all: initial; font: 500 11px -apple-system, system-ui, sans-serif; color: rgba(255,255,255,.75); margin-left: 2px; }
    </style>
    <button title="Download with MacIDM (⌥⇧P)"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg><span class="label"></span><kbd>⌥⇧P</kbd></button>`;
    const pinButton = pinShadow.querySelector("button");
    const pinLabel = pinShadow.querySelector(".label");

    const sendPinterest = () => {
      if (!pageKind() || pinButton.classList.contains("busy")) return;
      pinButton.classList.add("busy");
      pinLabel.textContent = "Opening in MacIDM…";
      api.runtime.sendMessage({ type: "pinterest", url: location.href })
        .then((r) => { pinLabel.textContent = r?.ok ? "Opened in MacIDM" : "MacIDM isn't connected"; })
        .catch(() => { pinLabel.textContent = "MacIDM isn't connected"; })
        .finally(() => setTimeout(() => { pinButton.classList.remove("busy"); refresh(); }, 2000));
    };

    // Pinterest changes pages without reloading, so keep the button in step with the URL.
    let lastPath = null;
    const refresh = () => {
      if (pinButton.classList.contains("busy")) return;
      const kind = pageKind();
      if (!pinHost.isConnected) document.documentElement.appendChild(pinHost);
      pinButton.style.display = kind ? "flex" : "none";
      pinLabel.textContent = kind === "pin" ? "Download pin" : "Download board";
    };
    setInterval(() => { if (location.pathname !== lastPath) { lastPath = location.pathname; refresh(); } }, 600);
    refresh();
    pinButton.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); sendPinterest(); }, true);

    // Chrome's own ⌥⇧P shortcut (when bound) arrives here from the background script.
    api.runtime.onMessage.addListener((message) => { if (message?.type === "pinterestShortcut") sendPinterest(); });

    // The shortcut is the one set in the extension options (⌥⇧P by default).
    // On window, in the capture phase: this runs before any of Pinterest's own key handlers.
    const keys = globalThis.MacIDMShortcuts?.watch((current) => {
      pinShadow.querySelector("kbd").textContent = globalThis.MacIDMShortcuts.label(current.shortcutPinterest);
      pinButton.title = "Download with MacIDM (" + globalThis.MacIDMShortcuts.label(current.shortcutPinterest) + ")";
    });
    window.addEventListener("keydown", (e) => {
      if (!keys || !globalThis.MacIDMShortcuts.matches(e, keys.shortcutPinterest)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      sendPinterest();
    }, true);
  }

  // Direct media files go straight to the segmented downloader; no menu needed.
  const DIRECT_MEDIA = /\.(mp4|m4v|webm|mov|mkv|mp3|m4a|ogg|wav)(\?|#|$)/i;

  let enabled = true;
  api.storage.sync.get({ videoButton: true }).then((s) => { enabled = s.videoButton; });
  api.storage.onChanged.addListener((changes) => {
    if (changes.videoButton) {
      enabled = changes.videoButton.newValue;
      if (!enabled) hide(true);
    }
  });

  // Closed shadow root keeps page CSS from restyling the button and the page from reading it.
  const hostEl = document.createElement("macidm-overlay");
  const shadow = hostEl.attachShadow({ mode: "closed" });
  shadow.innerHTML = `<style>
    .wrap { position: fixed; z-index: 2147483647; display: none; flex-direction: column; align-items: flex-end; font: 12px -apple-system, BlinkMacSystemFont, system-ui, sans-serif; }
    .btn { all: initial; display: flex; white-space: nowrap; align-items: center; gap: 6px; padding: 6px 11px; border-radius: 8px;
      background: rgba(22, 110, 240, .93); color: #fff; cursor: pointer; font: 600 12px -apple-system, system-ui, sans-serif;
      box-shadow: 0 2px 10px rgba(0,0,0,.35); }
    .btn:hover { background: rgb(22, 110, 240); }
    .btn.done { background: rgba(40, 150, 70, .95); }
    .btn.err { background: rgba(200, 50, 40, .95); }
    .btn svg { width: 14px; height: 14px; fill: #fff; }
    .caret { margin-left: 2px; opacity: .85; }
    .close { display: flex; align-items: center; margin: -6px -11px -6px 2px; padding: 0 9px; align-self: stretch;
      border-left: 1px solid rgba(255,255,255,.3); border-radius: 0 8px 8px 0; }
    .close:hover { background: rgba(0,0,0,.18); }
    .btn .close svg { width: 8px; height: 8px; fill: none; stroke: #fff; stroke-width: 2; }
    .menu { display: none; margin-top: 4px; min-width: 250px; max-width: 340px; padding: 4px; border-radius: 10px;
      background: rgba(32, 32, 36, .97); color: #f2f2f2; box-shadow: 0 6px 24px rgba(0,0,0,.45); }
    .item { all: initial; display: flex; justify-content: space-between; gap: 14px; box-sizing: border-box; width: 100%;
      padding: 7px 10px; border-radius: 6px; color: #f2f2f2; cursor: pointer; font: 12px -apple-system, system-ui, sans-serif; }
    .item:hover { background: rgb(22, 110, 240); color: #fff; }
    .item .size { opacity: .65; }
    .item:hover .size { opacity: .9; }
    .note { padding: 8px 10px; opacity: .8; line-height: 1.35; }
    .title { padding: 6px 10px 4px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .9; }
    .pending { display: inline-block; width: 46px; height: 9px; border-radius: 5px; vertical-align: middle;
      background: linear-gradient(90deg, rgba(255,255,255,.08), rgba(255,255,255,.28), rgba(255,255,255,.08));
      background-size: 200% 100%; animation: shimmer 1.1s linear infinite; }
    .status { display: flex; align-items: center; gap: 7px; padding: 2px 10px 6px; font-size: 11px; opacity: .65; }
    .spin { width: 10px; height: 10px; border: 2px solid rgba(255,255,255,.25); border-top-color: #fff;
      border-radius: 50%; animation: spin .8s linear infinite; }
    @keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
    @keyframes spin { to { transform: rotate(360deg); } }
    hr { border: 0; border-top: 1px solid rgba(255,255,255,.12); margin: 4px 6px; }
  </style>
  <div class="wrap">
    <button class="btn" title="Download with MacIDM"><svg viewBox="0 0 16 16"><path d="M7 1h2v7h3l-4 4-4-4h3zM2 13h12v2H2z"/></svg><span class="label">Download this video</span><span class="caret">▾</span><span class="close" title="Hide for this video"><svg viewBox="0 0 8 8"><path d="M1 1l6 6M7 1L1 7"/></svg></span></button>
    <div class="menu"></div>
  </div>`;
  const wrap = shadow.querySelector(".wrap");
  const button = shadow.querySelector(".btn");
  const label = shadow.querySelector(".label");
  const caret = shadow.querySelector(".caret");
  const menu = shadow.querySelector(".menu");
  const closeButton = shadow.querySelector(".close");
  // Videos the user closed the button on; it stays away until the page reloads.
  const dismissed = new WeakSet();

  let current = null;
  let hideTimer = null;
  let menuOpen = false;
  let busy = false;
  let frameQueued = false;
  // page URL -> { promise, result }. `result` is set once the host answers.
  const formatCache = new Map();
  let prefetchTimer = null;

  // The usual choices, offered instantly while the real list loads. yt-dlp picks the best
  // stream up to each height, so these work even before we know exactly what exists.
  const PROVISIONAL = [
    { code: "best", label: "MP4 · best quality" },
    { code: "video:1080", label: "MP4 · 1080p HD" },
    { code: "video:720", label: "MP4 · 720p HD" },
    { code: "video:480", label: "MP4 · 480p" },
    { code: "video:360", label: "MP4 · 360p" },
    { code: "audio:mp3", label: "MP3 · audio only" },
    { code: "audio:m4a", label: "M4A · audio only" },
  ];

  function lookup(pageUrl) {
    let entry = formatCache.get(pageUrl);
    if (!entry) {
      entry = { promise: null, result: null };
      entry.promise = send({ type: "videoFormats", pageUrl }).then((r) => {
        entry.result = r;
        if (!r?.ok) setTimeout(() => formatCache.delete(pageUrl), 5000); // allow a retry later
        return r;
      });
      formatCache.set(pageUrl, entry);
    }
    return entry;
  }

  function attach() {
    // In fullscreen only the fullscreen element is visible, so the button has to live inside it.
    const parent = document.fullscreenElement || document.documentElement;
    if (hostEl.parentNode !== parent) parent.appendChild(hostEl);
  }

  function hide(force = false) {
    if (!force && (busy || menuOpen)) return;
    closeMenu();
    wrap.style.display = "none";
    current = null;
  }

  function videoAt(x, y) {
    for (const v of document.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (r.width < 200 || r.height < 110 || dismissed.has(v)) continue; // skip thumbnails and tiny previews
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return v;
    }
    return null;
  }

  // Pinned by its right edge to the video's top-right corner, so the button never moves when
  // its label changes or the (wider) menu opens; the menu hangs below, right-aligned to it.
  function place(v) {
    const r = v.getBoundingClientRect();
    wrap.style.top = Math.max(r.top + 10, 4) + "px";
    wrap.style.left = "auto";
    wrap.style.right = Math.max(innerWidth - r.right + 10, 4) + "px";
  }

  // On feeds (Facebook, Instagram, X, Reddit…) the page URL isn't the video's own page.
  // Look around the video for a link to its post, which the video grabber can use.
  const PERMALINK = /\/(videos?|reels?|watch|status|shorts|p|comments|pin|posts)\/|\/share\/[vrp]\/|\/(permalink|story)\.php|[?&]v=|\/watch\/?\?/i;
  function permalinkFor(video) {
    if (PERMALINK.test(location.pathname + location.search)) return location.href;
    let node = video;
    for (let depth = 0; node && depth < 20; depth++, node = node.parentElement) {
      for (const a of node.querySelectorAll?.("a[href]") ?? []) {
        try {
          const url = new URL(a.href, location.href);
          const sameSite = url.hostname.split(".").slice(-2).join(".") === location.hostname.split(".").slice(-2).join(".");
          if (sameSite && PERMALINK.test(url.pathname + url.search)) return url.href;
        } catch {}
      }
    }
    return location.href;
  }

  // The most visible large video on screen.
  function largestVisible() {
    let best = null;
    let bestArea = 0;
    for (const v of document.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (r.width < 200 || r.height < 110 || dismissed.has(v)) continue;
      const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
      const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      const area = w > 0 && h > 0 ? w * h : 0;
      if (area > bestArea) { bestArea = area; best = v; }
    }
    return best;
  }

  // Always shown (no hover needed): on the video under the mouse, otherwise the most visible one.
  let lastMouse = null;
  function update() {
    frameQueued = false;
    if (!enabled) { hide(true); return; }
    if (menuOpen || busy) {
      if (current?.isConnected) place(current);
      return;
    }
    const v = (lastMouse && videoAt(lastMouse.x, lastMouse.y)) || largestVisible();
    if (!v) { hide(true); return; }
    if (v !== current) {
      current = v;
      const direct = DIRECT_MEDIA.test(v.currentSrc || v.src || "");
      caret.style.display = direct ? "none" : "";
      clearTimeout(prefetchTimer);
      if (!direct) prefetchTimer = setTimeout(() => { if (current === v) lookup(permalinkFor(v)); }, 800);
    }
    attach();
    wrap.style.display = "flex";
    place(v);
  }
  function scheduleUpdate() {
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(update);
  }

  document.addEventListener("mousemove", (e) => {
    lastMouse = { x: e.clientX, y: e.clientY };
    scheduleUpdate();
  }, { passive: true, capture: true });
  document.addEventListener("mouseleave", () => { lastMouse = null; scheduleUpdate(); });
  addEventListener("scroll", scheduleUpdate, { passive: true, capture: true });
  addEventListener("resize", scheduleUpdate, { passive: true });
  document.addEventListener("fullscreenchange", scheduleUpdate);
  // Pages add, move and resize players at any time (YouTube navigates without reloading).
  setInterval(scheduleUpdate, 500);

  // Clicking anywhere outside the menu closes it.
  document.addEventListener("mousedown", (e) => { if (menuOpen && !e.composedPath().includes(hostEl)) hide(true); }, true);
  document.addEventListener("keydown", (e) => { if (menuOpen && e.key === "Escape") hide(true); }, true);

  function flash(ok, text) {
    busy = true;
    closeMenu();
    button.className = "btn " + (ok ? "done" : "err");
    label.textContent = text;
    setTimeout(() => {
      button.className = "btn";
      label.textContent = "Download this video";
      busy = false;
      hide(true);
    }, ok ? 1800 : 3500);
  }

  function closeMenu() {
    menuOpen = false;
    menu.style.display = "none";
    menu.replaceChildren();
  }

  function note(text) {
    const div = document.createElement("div");
    div.className = "note";
    div.textContent = text;
    return div;
  }

  function item(text, size, onClick) {
    const b = document.createElement("button");
    b.className = "item";
    const l = document.createElement("span");
    l.textContent = text;
    b.append(l);
    if (size) {
      const s = document.createElement("span");
      s.className = "size";
      s.textContent = size;
      b.append(s);
    }
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onClick(); }, true);
    return b;
  }

  function formatSize(bytes) {
    if (!bytes) return "";
    const units = ["B", "KB", "MB", "GB"];
    let i = 0;
    while (bytes >= 1000 && i < units.length - 1) { bytes /= 1000; i++; }
    return (i < 2 ? Math.round(bytes) : bytes.toFixed(1)) + " " + units[i];
  }

  async function send(message) {
    try {
      return await api.runtime.sendMessage(message);
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }

  function choiceRow(c, pageUrl, title) {
    const size = c.size === undefined ? null : formatSize(c.size);
    const row = item(c.label, size, async () => {
      const r = await send({ type: "grabVideo", pageUrl, title: title || document.title, choice: c.code });
      flash(r?.ok, r?.ok ? "Opened in MacIDM" : "MacIDM isn't connected");
    });
    if (c.size === undefined) {
      const ph = document.createElement("span");
      ph.className = "pending";
      row.append(ph);
    }
    return row;
  }

  function renderMenu(pageUrl, result) {
    const rows = [];
    const header = document.createElement("div");
    header.className = "title";
    header.textContent = result?.ok ? result.title : document.title.replace(/ - YouTube$/, "");
    rows.push(header);
    if (result && !result.ok) {
      rows.push(note(result.error || "MacIDM isn't connected. Open MacIDM › Settings › Browser."));
    } else {
      if (!result) {
        const status = document.createElement("div");
        status.className = "status";
        const spin = document.createElement("span");
        spin.className = "spin";
        const text = document.createElement("span");
        text.textContent = "Checking sizes — you can pick now";
        status.append(spin, text);
        rows.push(status);
      }
      const choices = result?.choices ?? PROVISIONAL.map((c) => ({ ...c, size: undefined }));
      for (const c of choices) rows.push(choiceRow(c, pageUrl, result?.title));
    }
    rows.push(document.createElement("hr"));
    rows.push(item("More options in MacIDM…", "", async () => {
      const r = await send({ type: "grabVideo", pageUrl, title: document.title });
      flash(r?.ok, r?.ok ? "Opened in MacIDM" : "MacIDM isn't connected");
    }));
    menu.replaceChildren(...rows);
    place(current);
  }

  async function openMenu() {
    const pageUrl = permalinkFor(current);
    menuOpen = true;
    clearTimeout(hideTimer);
    clearTimeout(prefetchTimer);
    menu.style.display = "block";
    const entry = lookup(pageUrl);
    // Show at once: the real list if it's already in, otherwise the usual choices with loading sizes.
    renderMenu(pageUrl, entry.result);
    if (entry.result) return;
    const result = await entry.promise;
    if (menuOpen) renderMenu(pageUrl, result);
  }

  button.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (closeButton.contains(e.target)) {
      if (current) dismissed.add(current);
      hide(true);
      scheduleUpdate();
      return;
    }
    if (!current || busy) return;
    if (menuOpen) { closeMenu(); return; }
    const src = current.currentSrc || current.src || "";
    if (/^https?:/i.test(src) && DIRECT_MEDIA.test(src)) {
      const r = await send({ type: "grabVideo", pageUrl: location.href, src, title: document.title });
      flash(r?.ok, r?.ok ? "Sent to MacIDM" : "MacIDM isn't connected");
      return;
    }
    openMenu();
  }, true);
})();
