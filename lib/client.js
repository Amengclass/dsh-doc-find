/**
 * @aico/dsh-doc-find — browser half.
 *
 * Adds an in-document find bar to the right Sidebar's document preview
 * (`@deepseek-ai/dsh-client-ui-sidebar-documentpreview`):
 *
 * - a magnifier control in the preview header (`sidebar.right.tab.document.actions`);
 * - Ctrl/⌘+F opens it while a document preview is in view (`ctx.shortcuts`),
 *   falling through to the browser's own find everywhere else;
 * - matches are painted with the CSS Custom Highlight API — the preview DOM is
 *   never mutated, so React rendering, wrapping and auto-refresh keep working;
 * - Enter / Shift+Enter jump between matches, Escape closes;
 * - when a paged text preview has not loaded enough pages to contain a match,
 *   the bar clicks the preview's own “load more” control (bounded) and retries.
 *
 * Built as a hand-written module-loader bundle: the shell executes
 * `window.__ModuleLoader__.load({ id, factory })` and materializes the factory
 * lazily. No build step is needed for this package.
 */
window.__ModuleLoader__.load({
  id: "@aico/dsh-doc-find",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const react = require("react");
    const { createPortal } = require("react-dom");
    const h = react.createElement;

    const NS = "dsh-doc-find";
    const HIGHLIGHT_ALL = "dsh-doc-find";
    const HIGHLIGHT_CURRENT = "dsh-doc-find-current";
    const STYLE_ID = "dsh-doc-find/style";
    const MAX_HIGHLIGHT_RANGES = 2000;

    /** Implementation id of the plugin's searchable HTML renderer. */
    const HTML_SEARCH_ID = "@aico/dsh-doc-find/html";
    /** Marks the renderer's iframe as carrying the in-frame find protocol. */
    const HTML_PROTOCOL_MARK = "protocol";
    const HTML_MAX_ASSET_BYTES = 4 * 1024 * 1024;
    const HTML_MAX_TOTAL_BYTES = 32 * 1024 * 1024;
    const HTML_MAX_ASSETS = 64;

    /** Simplified Chinese copy. */
    const zh = {
      label: "在文档中查找",
      placeholder: "查找",
      previous: "上一个",
      next: "下一个",
      close: "关闭",
      matchCase: "区分大小写",
      noResults: "无结果",
      loading: "正在加载更多内容…",
      htmlTitle: "HTML(可查找)",
      htmlFrame: "HTML 文档预览",
      htmlLoading: "文档渲染中…",
      htmlFailed: "无法预览这份 HTML 文档",
    };

    /** English copy. */
    const en = {
      label: "Find in document",
      placeholder: "Find",
      previous: "Previous",
      next: "Next",
      close: "Close",
      matchCase: "Match case",
      noResults: "No results",
      loading: "Loading more content…",
      htmlTitle: "HTML (searchable)",
      htmlFrame: "HTML document preview",
      htmlLoading: "Rendering document…",
      htmlFailed: "This HTML document could not be previewed.",
    };

    const STYLE_CSS = [
      ".dsh-find-tool{width:28px;height:28px;color:var(--dsw-alias-label-secondary,#555);border-radius:var(--dsw-radius-sm,6px);cursor:pointer;background:0 0;border:none;flex:none;justify-content:center;align-items:center;padding:6px;line-height:1;display:inline-flex}",
      ".dsh-find-tool svg{width:15px;height:15px}",
      "@media (hover:hover){.dsh-find-tool:hover{color:var(--dsw-alias-label-primary,#111);background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}}",
      ".dsh-find-bar{position:absolute;top:6px;right:8px;z-index:40;box-sizing:border-box;display:flex;align-items:center;gap:6px;height:34px;padding:0 4px 0 9px;border-radius:9px;background:var(--dsw-alias-bg-layer-2,#fff);border:.5px solid var(--dsw-alias-border-l2,rgba(0,0,0,.14));box-shadow:0 6px 22px rgba(0,0,0,.16);color:var(--dsw-alias-label-primary,#111);font:12px/1.4 var(--dsw-font-family,system-ui,sans-serif)}",
      ".dsh-find-input{width:168px;height:24px;box-sizing:border-box;border:none;outline:none;background:transparent;color:inherit;font:inherit;padding:0 2px}",
      ".dsh-find-input::placeholder{color:var(--dsw-alias-label-tertiary,#999)}",
      ".dsh-find-count{min-width:46px;text-align:right;color:var(--dsw-alias-label-tertiary,#8a8a8a);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden}",
      ".dsh-find-sep{width:.5px;height:16px;background:var(--dsw-alias-border-l3,rgba(0,0,0,.12));flex:none}",
      ".dsh-find-btn{width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:var(--dsw-alias-label-secondary,#555);border-radius:5px;cursor:pointer;padding:0;font:inherit;flex:none}",
      ".dsh-find-btn svg{width:14px;height:14px}",
      ".dsh-find-btn[data-text]{font-size:12px;font-weight:600;letter-spacing:.2px}",
      "@media (hover:hover){.dsh-find-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));color:var(--dsw-alias-label-primary,#111)}}",
      ".dsh-find-btn[aria-pressed=true]{color:var(--dsw-alias-state-business-primary,#0a7cff);background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}",
      "::highlight(dsh-doc-find){background-color:rgba(255,196,0,.38);color:inherit}",
      "::highlight(dsh-doc-find-current){background-color:rgba(255,145,0,.82);color:#1a1a1a}",
      "body[data-ds-dark-theme] ::highlight(dsh-doc-find){background-color:rgba(255,214,10,.30)}",
      "body[data-ds-dark-theme] ::highlight(dsh-doc-find-current){background-color:rgba(255,170,0,.85);color:#101010}",
      ".dsh-doc-find-html-status{color:var(--dsw-alias-label-secondary,#666);white-space:normal;margin:0;padding:10px;font:12px/1.5 var(--dsw-font-family,system-ui,sans-serif)}",
    ].join("\n");

    /** Install the plugin stylesheet once per document. */
    function installStyle() {
      if (typeof document === "undefined") return;
      if (document.querySelector('style[data-plugin-css="' + STYLE_ID + '"]') !== null) return;
      const tag = document.createElement("style");
      tag.dataset.plugin = "dsh-doc-find";
      tag.dataset.pluginCss = STYLE_ID;
      tag.textContent = STYLE_CSS;
      document.head.appendChild(tag);
    }

    // ---------------------------------------------------------------- icons

    /** Build one 16×16 stroked icon. */
    const icon = (children) =>
      h(
        "svg",
        {
          viewBox: "0 0 16 16",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.4,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
        },
        children,
      );
    const ICON_SEARCH = icon([
      h("circle", { key: "c", cx: 7, cy: 7, r: 4.6 }),
      h("path", { key: "p", d: "M10.4 10.4 14 14" }),
    ]);
    const ICON_UP = icon([h("path", { key: "p", d: "M4 10.5 8 6.5l4 4" })]);
    const ICON_DOWN = icon([h("path", { key: "p", d: "M4 5.5 8 9.5l4-4" })]);
    const ICON_CLOSE = icon([h("path", { key: "p", d: "M4.5 4.5l7 7M11.5 4.5l-7 7" })]);

    // ------------------------------------------------------------ DOM views

    /** Frame roots of every mounted document preview → their open controller. */
    const finders = new Map();
    /** Most recently interacted preview, used when several panes are visible. */
    let lastFrame = null;

    /** Whether an element currently paints a non-empty box. */
    function isVisible(element) {
      if (!element || !element.isConnected) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }

    /** The preview frame that owns an element, if any. */
    function frameOf(element) {
      return element && typeof element.closest === "function"
        ? element.closest("[data-textpreview-url]")
        : null;
    }

    /** The scrolling document body inside a frame (`data-textpreview-body`). */
    function bodyOf(frame) {
      return frame ? frame.querySelector("[data-textpreview-body]") : null;
    }

    /** The subtree searched for matches: Markdown body, else the whole body. */
    function searchRootOf(frame) {
      const body = bodyOf(frame);
      if (!body) return null;
      return body.querySelector("[data-document-markdown]") || body;
    }

    /** The rendered-HTML iframe inside a preview frame, when that is the view. */
    function htmlIframeOf(frame) {
      return frame ? frame.querySelector("[data-html-preview]") : null;
    }

    /**
     * How the current HTML view can be searched, or null when it is not a
     * searchable HTML view. The plugin's own HTML renderer marks its iframe and
     * carries an in-frame postMessage find protocol (the document stays in an
     * opaque sandbox); any same-origin HTML frame is read directly.
     */
    function htmlSearchMode(frame) {
      const iframe = htmlIframeOf(frame);
      if (!iframe) return null;
      try {
        const document = iframe.contentDocument;
        if (document) return { iframe, document };
      } catch (error) {
        /* opaque origin: use the in-frame protocol instead */
      }
      return iframe.dataset.dshDocFindHtml === HTML_PROTOCOL_MARK ? { iframe, document: null } : null;
    }

    /**
     * Whether the preview exposes searchable text, directly or through the
     * in-frame HTML find protocol. Images and empty placeholders have no text;
     * there the plugin leaves `Ctrl+F` to the browser.
     */
    function isSearchable(frame) {
      if (htmlSearchMode(frame) !== null) return true;
      const root = searchRootOf(frame);
      return root !== null && root.textContent.trim().length > 0;
    }

    /** Choose the preview the find command should target, or null when none is visible. */
    function pickFrame() {
      const frames = [];
      for (const frame of finders.keys()) {
        if (frame.isConnected && isVisible(frame) && isSearchable(frame)) frames.push(frame);
      }
      if (frames.length === 0) return null;
      const active = document.activeElement;
      if (active && typeof active.closest === "function") {
        for (const frame of frames) if (frame.contains(active)) return frame;
      }
      if (lastFrame && frames.indexOf(lastFrame) !== -1) return lastFrame;
      return frames.length === 1 ? frames[0] : frames[frames.length - 1];
    }

    /** Whether an element consumes text input, so `Ctrl+F` must stay the browser's. */
    function isEditable(element) {
      if (!element || element.nodeType !== 1) return false;
      if (element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.tagName === "SELECT") return true;
      if (element.isContentEditable === true) return true;
      return typeof element.closest === "function" && element.closest('[contenteditable="true"], [role="textbox"]') !== null;
    }

    /**
     * The preview that currently owns focus, a text selection, or the last click
     * on its document. `Ctrl+F` is only taken over for one of these frames; with
     * the focus in a chat box or nothing focused inside a document it stays the
     * browser's own find.
     */
    function focusedFrame() {
      const frames = [];
      for (const frame of finders.keys()) {
        if (frame.isConnected && isVisible(frame) && isSearchable(frame)) frames.push(frame);
      }
      if (frames.length === 0) return null;
      const active = document.activeElement;
      if (active && typeof active.closest === "function") {
        // A repeat press while typing in the bar keeps the caret there instead
        // of opening the browser's find on top of the document.
        const bar = active.closest(".dsh-find-bar");
        if (bar) {
          for (const frame of frames) if (frame.contains(bar)) return frame;
        }
        if (isEditable(active)) return null;
        for (const frame of frames) if (frame.contains(active)) return frame;
      }
      const selection = typeof document.getSelection === "function" ? document.getSelection() : null;
      const anchor = selection ? selection.anchorNode : null;
      if (anchor) {
        const element = anchor.nodeType === 1 ? anchor : anchor.parentElement;
        for (const frame of frames) if (frame.contains(element)) return frame;
      }
      if (lastFrame && frames.indexOf(lastFrame) !== -1) return lastFrame;
      return null;
    }

    /** The window that owns a highlight registry: the given document, else this page. */
    function windowOf(document) {
      return document && document.defaultView ? document.defaultView : globalThis;
    }

    /** Remove both highlight layers, if the browser supports them. */
    function clearHighlights(document) {
      const win = windowOf(document);
      if (typeof win.CSS === "undefined" || !win.CSS.highlights) return;
      win.CSS.highlights.delete(HIGHLIGHT_ALL);
      win.CSS.highlights.delete(HIGHLIGHT_CURRENT);
    }

    /** Paint every match, with the active one in its own layer. */
    function paint(ranges, index, document) {
      const win = windowOf(document);
      if (typeof win.Highlight === "undefined" || typeof win.CSS === "undefined" || !win.CSS.highlights) return;
      win.CSS.highlights.set(HIGHLIGHT_ALL, new win.Highlight(...ranges.slice(0, MAX_HIGHLIGHT_RANGES)));
      if (index >= 0 && ranges[index]) {
        win.CSS.highlights.set(HIGHLIGHT_CURRENT, new win.Highlight(ranges[index]));
      } else {
        win.CSS.highlights.delete(HIGHLIGHT_CURRENT);
      }
    }

    /** Add the highlight rules to a searched iframe document. */
    function ensureHighlightStyle(document) {
      if (document.getElementById(STYLE_ID + "-frame")) return;
      const style = document.createElement("style");
      style.id = STYLE_ID + "-frame";
      style.textContent =
        "::highlight(" + HIGHLIGHT_ALL + "){background-color:rgba(255,196,0,.45);color:inherit}" +
        "::highlight(" + HIGHLIGHT_CURRENT + "){background-color:rgba(255,145,0,.9);color:#111}";
      (document.head || document.documentElement).appendChild(style);
    }

    /** Concatenate a subtree's visible text and keep each node's offsets. */
    function collectText(root) {
      const spans = [];
      let full = "";
      const owner = root.ownerDocument || document;
      const walker = owner.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node !== null) {
        const parent = node.parentElement;
        const value = node.nodeValue;
        if (
          value &&
          parent !== null &&
          parent.closest("button, script, style, [aria-hidden='true'], [data-text-interaction-exclude], [data-document-loading]") === null
        ) {
          const start = full.length;
          full += value;
          spans.push({ node, start, end: full.length });
        }
        node = walker.nextNode();
      }
      return { full, spans };
    }

    /** Index of the first span containing `position` (spans are ordered). */
    function spanAt(spans, position) {
      let low = 0;
      let high = spans.length - 1;
      let answer = -1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if (spans[mid].end > position) {
          answer = mid;
          high = mid - 1;
        } else {
          low = mid + 1;
        }
      }
      return answer;
    }

    /** Build a Range for [start, end) over the collected spans. */
    function rangeFor(spans, start, end) {
      const first = spanAt(spans, start);
      const last = spanAt(spans, end - 1);
      if (first < 0 || last < 0) return null;
      const owner = spans[first].node.ownerDocument || document;
      const range = owner.createRange();
      range.setStart(spans[first].node, start - spans[first].start);
      range.setEnd(spans[last].node, end - spans[last].start);
      return range;
    }

    /** Nearest scrollable ancestor of a match, bounded by the preview frame. */
    function scrollPortOf(node, frame) {
      let element = node && node.nodeType === 1 ? node : node && node.parentElement;
      while (element && element !== frame) {
        const style = window.getComputedStyle(element);
        if (
          (style.overflowY === "auto" || style.overflowY === "scroll") &&
          element.scrollHeight > element.clientHeight + 1
        ) {
          return element;
        }
        element = element.parentElement;
      }
      return bodyOf(frame);
    }

    /** Bring one match into the middle of its scrollport. */
    function scrollTo(range, frame) {
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      const port = scrollPortOf(range.startContainer.parentElement, frame);
      if (!port) return;
      const portRect = port.getBoundingClientRect();
      if (rect.top >= portRect.top + 8 && rect.bottom <= portRect.bottom - 8) return;
      const target = port.scrollTop + (rect.top - portRect.top) - (portRect.height - rect.height) / 2;
      port.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
    }

    /** Bring a match inside a searched iframe document into its viewport. */
    function scrollInside(range) {
      const node = range.startContainer;
      const element = node.nodeType === 1 ? node : node.parentElement;
      if (element && element.scrollIntoView) {
        element.scrollIntoView({ block: "center", inline: "nearest" });
      }
    }

    // ------------------------------------------------- searchable HTML view
    //
    // Rendered HTML normally lives in an iframe the parent page cannot read.
    // The plugin therefore registers its own HTML renderer through the host's
    // public documentPreviews registry (priority "extension" outranks the
    // builtin one), renders the file itself in an opaque `allow-scripts`
    // sandbox, and injects a find protocol into that document. Installing the
    // plugin adds this renderer; uninstalling removes it and dsh falls back to
    // its own HTML preview. No host file is touched.

    /**
     * Protocol injected into the renderer's iframe. It searches and highlights
     * its own document, reports `{count, index}` back through postMessage, and
     * turns Ctrl/⌘+F pressed inside the frame into an open request for the
     * header find bar (keydown does not bubble out of the iframe).
     */
    const HTML_PROTOCOL_SOURCE = `(function () {
  var ALL = 'dsh-doc-find-html';
  var CUR = 'dsh-doc-find-html-current';
  var STYLE_ID = 'dsh-doc-find-html-style';
  var ranges = [];
  var index = 0;

  function supports() {
    return window.CSS && window.CSS.highlights && window.Highlight;
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      '::highlight(dsh-doc-find-html){background-color:rgba(255,196,0,.45);color:inherit}' +
      '::highlight(dsh-doc-find-html-current){background-color:rgba(255,145,0,.9);color:#111}';
    (document.head || document.documentElement).appendChild(style);
  }

  function clear() {
    ranges = [];
    index = 0;
    if (supports()) {
      CSS.highlights.delete(ALL);
      CSS.highlights.delete(CUR);
    }
  }

  function paint() {
    if (!supports()) return;
    CSS.highlights.set(ALL, new Highlight(...ranges.slice(0, 2000)));
    if (ranges[index]) CSS.highlights.set(CUR, new Highlight(ranges[index]));
    else CSS.highlights.delete(CUR);
  }

  function scrollToCurrent() {
    var range = ranges[index];
    if (!range) return;
    var node = range.startContainer;
    var element = node.nodeType === 1 ? node : node.parentElement;
    if (element && element.scrollIntoView) {
      element.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }

  function collect() {
    var body = document.body;
    if (!body) return { full: '', spans: [] };
    var walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    var spans = [];
    var full = '';
    var node = walker.nextNode();
    while (node) {
      var parent = node.parentElement;
      var value = node.nodeValue;
      if (
        value &&
        parent &&
        parent.closest('script,style,noscript,template,[aria-hidden="true"]') === null
      ) {
        var start = full.length;
        full += value;
        spans.push({ node: node, start: start, end: full.length });
      }
      node = walker.nextNode();
    }
    return { full: full, spans: spans };
  }

  function spanAt(spans, position) {
    var low = 0;
    var high = spans.length - 1;
    var answer = -1;
    while (low <= high) {
      var mid = (low + high) >> 1;
      if (spans[mid].end > position) {
        answer = mid;
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }
    return answer;
  }

  function find(query, caseSensitive) {
    clear();
    if (!query) return 0;
    var collected = collect();
    var haystack = caseSensitive ? collected.full : collected.full.toLowerCase();
    var needle = caseSensitive ? query : query.toLowerCase();
    var found = [];
    var from = 0;
    while (needle.length > 0) {
      var at = haystack.indexOf(needle, from);
      if (at < 0) break;
      var first = spanAt(collected.spans, at);
      var last = spanAt(collected.spans, at + needle.length - 1);
      if (first >= 0 && last >= 0) {
        var range = document.createRange();
        range.setStart(collected.spans[first].node, at - collected.spans[first].start);
        range.setEnd(collected.spans[last].node, at + needle.length - collected.spans[last].start);
        found.push(range);
      }
      from = at + Math.max(1, needle.length);
    }
    ranges = found;
    return ranges.length;
  }

  function reply() {
    try {
      window.parent.postMessage(
        { source: 'dsh-doc-find', type: 'result', count: ranges.length, index: index },
        '*'
      );
    } catch (error) {
      /* opaque origins may still refuse in unusual embeddings */
    }
  }

  window.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    if (typeof event.key !== 'string' || event.key.toLowerCase() !== 'f') return;
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    var target = event.target;
    if (
      target &&
      target.nodeType === 1 &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable === true)
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    try {
      window.parent.postMessage({ source: 'dsh-doc-find', type: 'open' }, '*');
    } catch (error) {
      /* opaque origins may still refuse in unusual embeddings */
    }
  }, true);

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'dsh-doc-find') return;
    if (data.type === 'search') {
      ensureStyle();
      var count = find(data.query || '', !!data.caseSensitive);
      index = count ? Math.min(Math.max(data.index | 0, 0), count - 1) : 0;
      paint();
      scrollToCurrent();
      reply();
    } else if (data.type === 'step') {
      if (ranges.length) {
        index = (index + (data.delta | 0) + ranges.length) % ranges.length;
        paint();
        scrollToCurrent();
      }
      reply();
    } else if (data.type === 'clear') {
      clear();
      reply();
    } else if (data.type === 'ping') {
      reply();
    }
  });

  ensureStyle();
})();`;

    // The `dsh-resource://file/` address grammar, ported from
    // `@deepseek-ai/dsh-util-workspace-path` (MIT) so this package keeps zero
    // runtime dependencies.
    const FILE_ADDRESS_PREFIX = "dsh-resource://file/";

    /** Component-encode one id or path segment, keeping `:` literal for drives. */
    function encodeSegment(segment) {
      return encodeURIComponent(segment).replace(/%3A/gi, ":");
    }

    /** Encode a `/`-separated path segment by segment. */
    function encodePath(path) {
      return path.split("/").map(encodeSegment).join("/");
    }

    /** Address of a file read through one Session. */
    function sessionFileAddress(sessionId, path) {
      const normalized = path.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
      return FILE_ADDRESS_PREFIX + "session/" + encodeSegment(sessionId) + "/" + encodePath(normalized);
    }

    /** Read a session file address back into its parts, or undefined. */
    function parseFileAddress(address) {
      try {
        if (!address.startsWith(FILE_ADDRESS_PREFIX)) return undefined;
        const end = address.search(/[?#]/);
        const [scope, ...rest] = address
          .slice(FILE_ADDRESS_PREFIX.length, end === -1 ? undefined : end)
          .split("/");
        if (scope !== "session") return undefined;
        const [id, ...segments] = rest;
        if (id === undefined || id === "" || segments.length === 0) return undefined;
        return {
          scope,
          sessionId: decodeURIComponent(id),
          path: segments.map(decodeURIComponent).join("/"),
        };
      } catch (error) {
        return undefined;
      }
    }

    /** Break a session file address into its session id and path. */
    function hostFileOf(address) {
      const parsed = parseFileAddress(address);
      if (!parsed) throw new Error("dsh-doc-find: not a session file address \"" + address + "\"");
      return { sessionId: parsed.sessionId, path: parsed.path };
    }

    /** Decode complete UTF-8 text, rejecting invalid byte sequences. */
    function decodeHtmlText(data) {
      return new TextDecoder("utf-8", { fatal: true }).decode(data);
    }

    /** Encode Unicode text for the iframe's base64 payload. */
    function encodeHtmlText(text) {
      const bytes = new TextEncoder().encode(text);
      const chunks = [];
      for (let offset = 0; offset < bytes.length; offset += 32768) {
        chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 32768)));
      }
      return btoa(chunks.join(""));
    }

    /** Whether a reference may be read relative to the original HTML file. */
    function isRelativeHtmlReference(reference) {
      return reference.length > 0 && !/^(?:[a-z][a-z\d+.-]*:|[/\\#?])/iu.test(reference) && !reference.includes("\0");
    }

    /**
     * Collect direct `.js` / `.css` references without mounting the document,
     * mirroring the host's HTML packaging limits, then hand them to the iframe.
     */
    async function packHtml(data, readRelative, signal) {
      signal.throwIfAborted();
      let total = data.byteLength;
      if (total > HTML_MAX_TOTAL_BYTES) throw new Error("HTML package exceeds its total byte limit");
      const template = document.createElement("template");
      template.innerHTML = decodeHtmlText(data);
      const assets = [];
      if (template.content.querySelector("base[href]") !== null) return { data, assets };
      const seen = new Set();
      for (const element of template.content.querySelectorAll("script[src],link[href]")) {
        const script = element.localName === "script";
        const type = element.getAttribute("type")?.trim().toLowerCase() ?? "";
        if (script && !["", "text/javascript", "application/javascript"].includes(type)) continue;
        if (!script && !(element.getAttribute("rel") ?? "").toLowerCase().split(/\s+/u).includes("stylesheet")) continue;
        const reference = element.getAttribute(script ? "src" : "href");
        const suffix = reference.search(/[?#]/u);
        const path = suffix === -1 ? reference : reference.slice(0, suffix);
        if (!isRelativeHtmlReference(reference) || !(script ? /\.js$/iu : /\.css$/iu).test(path)) continue;
        const kind = script ? "script" : "stylesheet";
        const key = kind + ":" + reference;
        if (seen.has(key)) continue;
        if (assets.length >= HTML_MAX_ASSETS) throw new Error("HTML package exceeds its asset count limit");
        signal.throwIfAborted();
        const asset = await readRelative(reference, signal);
        signal.throwIfAborted();
        const size = asset.data.byteLength;
        if (size > HTML_MAX_ASSET_BYTES) throw new Error("HTML asset exceeds its byte limit");
        total += size;
        if (total > HTML_MAX_TOTAL_BYTES) throw new Error("HTML package exceeds its total byte limit");
        decodeHtmlText(asset.data);
        assets.push({ kind, reference, data: asset.data });
        seen.add(key);
      }
      return { data, assets };
    }

    /** Read a relative HTML dependency through the owning tab's Session. */
    function createReadHtmlRelative(readRelated, address, lifetime, addResource) {
      return async (reference, signal) => {
        const suffix = reference.search(/[?#]/u);
        const path = decodeURIComponent(suffix === -1 ? reference : reference.slice(0, suffix));
        if (
          path.length === 0 ||
          /^(?:[a-z][a-z\d+.-]*:|[/\\])/iu.test(path) ||
          path.includes("\0") ||
          path.includes("\\")
        ) {
          throw new Error("HTML dependency must use a relative file path");
        }
        const combined = AbortSignal.any([lifetime, signal]);
        combined.throwIfAborted();
        const file = hostFileOf(address);
        const result = await readRelated(address, path, combined);
        combined.throwIfAborted();
        if (!result.ok) {
          if ("path" in result.error.details && typeof result.error.details.path === "string") {
            addResource(sessionFileAddress(file.sessionId, result.error.details.path));
          }
          throw new Error(result.error.message);
        }
        addResource(sessionFileAddress(file.sessionId, result.value.absolutePath));
        return result.value;
      };
    }

    /**
     * Build the iframe document: the file's HTML with relative assets rewired
     * to blob URLs, followed by the find protocol.
     */
    function buildHtmlDocument(bundle) {
      return `<!doctype html><meta charset="utf-8"><script>(()=>{
const bytes=data=>Uint8Array.from(atob(data),character=>character.charCodeAt(0));
const text=data=>new TextDecoder('utf-8',{fatal:true}).decode(bytes(data));
const bundle=JSON.parse(text("${encodeHtmlText(
        JSON.stringify({
          html: decodeHtmlText(bundle.data),
          assets: bundle.assets.map((asset) => ({
            kind: asset.kind,
            reference: asset.reference,
            text: decodeHtmlText(asset.data),
          })),
        }),
      )}"));
let html=bundle.html;
if(bundle.assets.length){
  const parsed=new DOMParser().parseFromString(html,'text/html');
  for(const asset of bundle.assets){
    const script=asset.kind==='script';
    const url=URL.createObjectURL(new Blob([asset.text],{type:script?'application/javascript':'text/css'}));
    const attribute=script?'src':'href';
    for(const element of parsed.querySelectorAll(script?'script[src]':'link[rel~="stylesheet" i][href]')){
      if(element.getAttribute(attribute)===asset.reference)element.setAttribute(attribute,url);
    }
  }
  html='<!doctype html>'+parsed.documentElement.outerHTML;
}
document.open();document.write(html);document.close();
try{
  const findScript=document.createElement('script');
  findScript.textContent=${JSON.stringify(HTML_PROTOCOL_SOURCE)};
  (document.body||document.documentElement).appendChild(findScript);
}catch(error){}
})()<\/script>`;
    }

    /** iframe styling shared with the host's HTML body. */
    const HTML_FRAME_STYLE = {
      background: "var(--dsw-alias-bg-base)",
      border: "none",
      width: "100%",
      height: "100%",
      minHeight: 240,
      display: "block",
    };

    /**
     * The plugin's HTML renderer body. It receives the file's complete bytes,
     * packages relative assets, and mounts an opaque iframe that carries the
     * find protocol.
     */
    function HtmlSearchBody(props) {
      const { content, resourceAddress, readRelated, useTabInfo, addResource, setResources, t } = props;
      const tab = typeof useTabInfo === "function" ? useTabInfo().tab : null;
      const data = content && content.kind === "bytes" ? content.data : null;
      const [frame, setFrame] = react.useState(null);
      const frameName = "dsh-sidebar-html-" + (tab ? tab.id : "document");

      react.useEffect(() => {
        if (!data) return undefined;
        const controller = new AbortController();
        const lifetime = tab && tab.signal ? tab.signal : controller.signal;
        const resources = new Set();
        let url;
        (async () => {
          try {
            const readRelative = createReadHtmlRelative(readRelated, resourceAddress, lifetime, (address) => {
              resources.add(address);
              addResource(address);
            });
            const bundle = await packHtml(data, readRelative, controller.signal);
            controller.signal.throwIfAborted();
            const html = buildHtmlDocument(bundle);
            url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
            setFrame({ data, url });
          } catch (error) {
            if (!controller.signal.aborted) setFrame({ data, url: undefined });
          } finally {
            if (!controller.signal.aborted && !lifetime.aborted) setResources([...resources]);
          }
        })();
        return () => {
          controller.abort();
          if (url !== undefined) URL.revokeObjectURL(url);
        };
      }, [data, readRelated, resourceAddress, addResource, setResources, tab && tab.signal]);

      if (!data) return null;
      if (!frame || frame.data !== data) {
        return h("p", { className: "dsh-doc-find-html-status" }, t ? t("htmlLoading") : "…");
      }
      if (frame.url === undefined) {
        return h(
          "p",
          { className: "dsh-doc-find-html-status", role: "alert" },
          t ? t("htmlFailed") : "HTML preview failed",
        );
      }
      return h("iframe", {
        key: frame.url,
        name: frameName,
        style: HTML_FRAME_STYLE,
        src: frame.url,
        sandbox: "allow-scripts",
        title: t ? t("htmlFrame") : "HTML",
        "data-html-preview": true,
        "data-dsh-doc-find-html": HTML_PROTOCOL_MARK,
      });
    }

    // ------------------------------------------------------------ components

    /**
     * Header control + find bar for one document preview.
     * @param props - injected `t`, `fallbackShortcut`, the shortcut catalog hook,
     *   and the owner's `absolutePath`.
     */
    function DocFindAction(props) {
      const t = props.t;
      const buttonRef = react.useRef(null);
      const [frame, setFrame] = react.useState(null);
      const [portalHost, setPortalHost] = react.useState(null);
      const [open, setOpen] = react.useState(false);
      const [available, setAvailable] = react.useState(false);
      const command =
        typeof props.useShortcuts === "function"
          ? props.useShortcuts((entries) => entries.find((entry) => entry.id === FIND_COMMAND_ID))
          : undefined;
      const binding = command && command.keys && command.keys.length > 0 ? command.keys.join("") : "";
      const contextKey = primaryFindShortcut();
      // `Ctrl+F` is the shortcut on both shells. A user-assigned global chord,
      // when present, is shown next to it.
      const shortcutText = binding && binding !== contextKey ? contextKey + " / " + binding : contextKey || props.fallbackShortcut;
      const ariaKeyshortcuts =
        [...new Set([primaryFindAria(), command && command.aria].filter(Boolean))].join(" ") || undefined;

      react.useEffect(() => {
        const button = buttonRef.current;
        if (!button) return undefined;
        const frameElement = frameOf(button);
        if (!frameElement) return undefined;
        const controller = {
          frame: frameElement,
          open: () => {
            setOpen(true);
            // A repeat press must refocus and reselect an already open bar.
            frameElement.dispatchEvent(new CustomEvent("dsh-doc-find:focus"));
          },
        };
        // A keydown inside a rendered-HTML iframe cannot reach this document,
        // so the iframe (or, for static previews, this listener) asks the
        // controller to open the bar.
        const requestOpen = () => controller.open();
        frameElement.addEventListener("dsh-doc-find:open-request", requestOpen);
        finders.set(frameElement, controller);
        setFrame(frameElement);
        setPortalHost(frameElement.querySelector("[data-textpreview-content]"));
        lastFrame = frameElement;
        return () => {
          frameElement.removeEventListener("dsh-doc-find:open-request", requestOpen);
          if (finders.get(frameElement) === controller) finders.delete(frameElement);
          if (lastFrame === frameElement) lastFrame = null;
        };
      }, []);

      react.useEffect(() => {
        if (!frame) return undefined;
        let timer = 0;
        const check = () => {
          const searchable = isSearchable(frame);
          setAvailable(searchable);
          // Switching to an HTML (sandboxed iframe) view retires the bar: the
          // source text is no longer reachable from this document. An empty
          // text preview mid-load keeps the bar open.
          if (!searchable && frame.querySelector("[data-html-preview]")) setOpen(false);
        };
        const schedule = () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(check, 140);
        };
        const observer = new MutationObserver(schedule);
        observer.observe(frame, { childList: true, subtree: true, characterData: true });
        check();
        return () => {
          observer.disconnect();
          window.clearTimeout(timer);
        };
      }, [frame]);

      // Static HTML previews are same-origin, so this document can listen for
      // Ctrl+F inside them directly; interactive ones keep the opaque sandbox
      // and post an open request from their own protocol script.
      react.useEffect(() => {
        if (!frame) return undefined;
        const attached = new Set();
        const handler = (event) => {
          if (event.defaultPrevented || event.isComposing || event.repeat) return;
          if (typeof event.key !== "string" || event.key.toLowerCase() !== "f") return;
          if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
          if (isEditable(event.target)) return;
          event.preventDefault();
          event.stopPropagation();
          frame.dispatchEvent(new CustomEvent("dsh-doc-find:open-request"));
        };
        const attach = () => {
          const iframe = frame.querySelector("[data-html-preview]");
          if (!iframe) return;
          let document = null;
          try {
            document = iframe.contentDocument;
          } catch (error) {
            return; // interactive sandbox: its own protocol handles the key
          }
          if (!document || attached.has(document)) return;
          document.addEventListener("keydown", handler, true);
          attached.add(document);
        };
        attach();
        const observer = new MutationObserver(attach);
        observer.observe(frame, { childList: true, subtree: true });
        frame.addEventListener("load", attach, true);
        // Interactive HTML previews run in an opaque-origin sandbox, so their
        // injected protocol forwards Ctrl+F through postMessage instead.
        const onMessage = (event) => {
          const data = event.data;
          if (!data || data.source !== "dsh-doc-find" || data.type !== "open") return;
          const iframe = frame.querySelector("[data-html-preview]");
          if (!iframe || event.source !== iframe.contentWindow) return;
          frame.dispatchEvent(new CustomEvent("dsh-doc-find:open-request"));
        };
        window.addEventListener("message", onMessage);
        return () => {
          observer.disconnect();
          frame.removeEventListener("load", attach, true);
          window.removeEventListener("message", onMessage);
          for (const document of attached) document.removeEventListener("keydown", handler, true);
        };
      }, [frame]);

      return h(
        react.Fragment,
        null,
        h(
          "button",
          {
            ref: buttonRef,
            type: "button",
            className: "dsh-find-tool",
            "aria-label": t("label"),
            "aria-keyshortcuts": ariaKeyshortcuts,
            "aria-pressed": open ? "true" : "false",
            title: t("label") + (shortcutText ? " (" + shortcutText + ")" : ""),
            style: available ? undefined : { display: "none" },
            onClick: () => setOpen((value) => !value),
          },
          ICON_SEARCH,
        ),
        open && portalHost
          ? createPortal(h(FindBar, { frame: frame, t: t, onClose: () => setOpen(false) }), portalHost)
          : null,
      );
    }

    /**
     * The floating find bar bound to one preview frame.
     * @param props - `frame`, localized `t`, and `onClose`.
     */
    function FindBar(props) {
      const t = props.t;
      const frame = props.frame;
      const inputRef = react.useRef(null);
      const rangesRef = react.useRef([]);
      const currentRef = react.useRef(0);
      const queryRef = react.useRef("");
      const caseRef = react.useRef(false);
      const pumpTokenRef = react.useRef(0);
      const [query, setQuery] = react.useState("");
      const [matchCase, setMatchCase] = react.useState(false);
      const [count, setCount] = react.useState(0);
      const [current, setCurrent] = react.useState(0);
      const [pending, setPending] = react.useState(false);

      const remoteSeqRef = react.useRef(0);
      const repliedRef = react.useRef(false);
      const activeDocRef = react.useRef(null);

      /** Post one search request into an interactive HTML iframe. */
      const postHtmlSearch = (html, keepIndex) => {
        const seq = ++remoteSeqRef.current;
        repliedRef.current = false;
        const send = () => {
          if (seq !== remoteSeqRef.current) return;
          try {
            html.iframe.contentWindow.postMessage(
              {
                source: "dsh-doc-find",
                type: "search",
                query: queryRef.current,
                caseSensitive: caseRef.current,
                index: keepIndex ? currentRef.current : 0,
              },
              "*",
            );
          } catch (error) {
            setPending(false);
          }
        };
        send();
        // The protocol may still be installing while the iframe loads.
        window.setTimeout(() => {
          if (seq === remoteSeqRef.current && !repliedRef.current) send();
        }, 350);
      };

      /** Recompute matches from the current DOM; returns the match count. */
      const runSearch = react.useCallback(
        (keepIndex) => {
          const needle = queryRef.current;
          const html = htmlSearchMode(frame);
          const direct = html && html.document ? html.document : null;
          activeDocRef.current = direct;
          clearHighlights();
          if (direct) clearHighlights(direct);

          if (html && !direct) {
            // Interactive sandbox: the iframe searches itself and replies.
            if (!needle) {
              remoteSeqRef.current += 1;
              try {
                html.iframe.contentWindow.postMessage({ source: "dsh-doc-find", type: "clear" }, "*");
              } catch (error) {
                /* iframe may be gone */
              }
              rangesRef.current = [];
              setCount(0);
              setCurrent(0);
              setPending(false);
              return 0;
            }
            rangesRef.current = [];
            setPending(true);
            postHtmlSearch(html, keepIndex);
            return -1;
          }

          const root = direct ? direct.body || direct.documentElement : searchRootOf(frame);
          if (!needle || !root) {
            rangesRef.current = [];
            setCount(0);
            setCurrent(0);
            setPending(false);
            return 0;
          }
          if (direct) ensureHighlightStyle(direct);
          const collected = collectText(root);
          const haystack = caseRef.current ? collected.full : collected.full.toLowerCase();
          const target = caseRef.current ? needle : needle.toLowerCase();
          const found = [];
          let from = 0;
          while (target.length > 0) {
            const at = haystack.indexOf(target, from);
            if (at < 0) break;
            const range = rangeFor(collected.spans, at, at + target.length);
            if (range) found.push(range);
            from = at + Math.max(1, target.length);
          }
          rangesRef.current = found;
          setCount(found.length);
          const index = found.length === 0 ? 0 : keepIndex ? Math.min(currentRef.current, found.length - 1) : 0;
          currentRef.current = index;
          setCurrent(index);
          paint(found, index, direct || undefined);
          if (found.length > 0) {
            setPending(false);
            if (direct) scrollInside(found[index]);
            else scrollTo(found[index], frame);
          }
          return found.length;
        },
        [frame],
      );

      /** Click the preview's own “load more” control while nothing matched. */
      const pump = react.useCallback(
        (token, attempt) => {
          if (token !== pumpTokenRef.current || attempt > 20) {
            setPending(false);
            return;
          }
          const body = bodyOf(frame);
          const more = body ? body.querySelector("[data-textpreview-more]") : null;
          if (!more) {
            setPending(false);
            return;
          }
          setPending(true);
          if (more.disabled) {
            window.setTimeout(() => pump(token, attempt + 1), 180);
            return;
          }
          more.click();
          window.setTimeout(() => {
            if (token !== pumpTokenRef.current) return;
            if (runSearch(true) > 0) {
              setPending(false);
              return;
            }
            pump(token, attempt + 1);
          }, 240);
        },
        [frame, runSearch],
      );

      /** Start a fresh search for the current query. */
      const beginSearch = react.useCallback(
        (keepIndex) => {
          pumpTokenRef.current += 1;
          const token = pumpTokenRef.current;
          setPending(false);
          const found = runSearch(keepIndex);
          if (found === 0 && queryRef.current) pump(token, 0);
        },
        [runSearch, pump],
      );

      react.useEffect(() => {
        const body = bodyOf(frame);
        if (!body) return undefined;
        let timer = 0;
        const observer = new MutationObserver(() => {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            if (queryRef.current) runSearch(true);
          }, 160);
        });
        observer.observe(body, { childList: true, subtree: true, characterData: true });
        return () => {
          observer.disconnect();
          window.clearTimeout(timer);
        };
      }, [frame, runSearch]);

      react.useEffect(() => {
        const onMessage = (event) => {
          const html = htmlSearchMode(frame);
          if (!html || html.document) return;
          if (event.source !== html.iframe.contentWindow) return;
          const data = event.data;
          if (!data || data.source !== "dsh-doc-find" || data.type !== "result") return;
          repliedRef.current = true;
          remoteSeqRef.current += 1;
          const nextCount = typeof data.count === "number" ? data.count : 0;
          const nextIndex = typeof data.index === "number" ? data.index : 0;
          currentRef.current = nextIndex;
          setCount(nextCount);
          setCurrent(nextIndex);
          setPending(false);
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
      }, [frame]);

      react.useEffect(() => {
        const previous = document.activeElement;
        const focus = () => {
          if (!inputRef.current) return;
          inputRef.current.focus();
          inputRef.current.select();
        };
        focus();
        const frameElement = props.frame;
        frameElement.addEventListener("dsh-doc-find:focus", focus);
        return () => {
          frameElement.removeEventListener("dsh-doc-find:focus", focus);
          pumpTokenRef.current += 1;
          remoteSeqRef.current += 1;
          const html = htmlSearchMode(props.frame);
          if (html && !html.document) {
            try {
              html.iframe.contentWindow.postMessage({ source: "dsh-doc-find", type: "clear" }, "*");
            } catch (error) {
              /* iframe may be gone */
            }
          }
          if (html && html.document) clearHighlights(html.document);
          clearHighlights();
          if (previous && previous.isConnected && typeof previous.focus === "function") {
            previous.focus({ preventScroll: true });
          }
        };
      }, []);

      const close = () => props.onClose();

      const update = (value, matchCaseValue) => {
        queryRef.current = value;
        caseRef.current = matchCaseValue;
        setQuery(value);
        setMatchCase(matchCaseValue);
        beginSearch(false);
      };

      const step = (delta) => {
        const html = htmlSearchMode(frame);
        if (html && !html.document) {
          // The iframe moves to the next match and reports the new index.
          try {
            html.iframe.contentWindow.postMessage(
              { source: "dsh-doc-find", type: "step", delta },
              "*",
            );
          } catch (error) {
            /* iframe may be gone */
          }
          return;
        }
        const ranges = rangesRef.current;
        if (ranges.length === 0) return;
        const index = (currentRef.current + delta + ranges.length) % ranges.length;
        currentRef.current = index;
        setCurrent(index);
        paint(ranges, index, activeDocRef.current || undefined);
        if (activeDocRef.current) scrollInside(ranges[index]);
        else scrollTo(ranges[index], frame);
      };

      const onKeyDown = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          step(event.shiftKey ? -1 : 1);
        }
        // Other keys (including Ctrl+F) stay available to the app's shortcut
        // service; the input itself must not swallow them.
      };

      const counter =
        count > 0 ? current + 1 + "/" + count : pending ? t("loading") : query ? t("noResults") : "";

      return h(
        "div",
        {
          className: "dsh-find-bar",
          role: "search",
          "data-dsh-doc-find": true,
          onMouseDown: (event) => event.stopPropagation(),
          onKeyDown: onKeyDown,
          onKeyUp: (event) => event.stopPropagation(),
        },
        h("input", {
          ref: inputRef,
          className: "dsh-find-input",
          type: "search",
          value: query,
          placeholder: t("placeholder"),
          "aria-label": t("label"),
          spellCheck: false,
          autoComplete: "off",
          onChange: (event) => update(event.target.value, caseRef.current),
        }),
        h("span", { className: "dsh-find-count", "aria-live": "polite" }, counter),
        h("span", { className: "dsh-find-sep" }),
        h(
          "button",
          {
            type: "button",
            className: "dsh-find-btn",
            "data-text": true,
            "aria-label": t("matchCase"),
            title: t("matchCase"),
            "aria-pressed": matchCase,
            onClick: () => update(queryRef.current, !caseRef.current),
          },
          "Aa",
        ),
        h(
          "button",
          {
            type: "button",
            className: "dsh-find-btn",
            "aria-label": t("previous"),
            title: t("previous") + " (Shift+Enter)",
            disabled: count === 0,
            onClick: () => step(-1),
          },
          ICON_UP,
        ),
        h(
          "button",
          {
            type: "button",
            className: "dsh-find-btn",
            "aria-label": t("next"),
            title: t("next") + " (Enter)",
            disabled: count === 0,
            onClick: () => step(1),
          },
          ICON_DOWN,
        ),
        h(
          "button",
          {
            type: "button",
            className: "dsh-find-btn",
            "aria-label": t("close"),
            title: t("close") + " (Esc)",
            onClick: close,
          },
          ICON_CLOSE,
        ),
      );
    }

    // ----------------------------------------------------------- shortcuts

    const FIND_COMMAND_ID = "sidebar.document.find";

    /** The browser's own find chord, which the document takes over while focused. */
    function primaryFindShortcut() {
      const device = typeof navigator !== "undefined" ? navigator.platform : "";
      return /darwin|mac|iphone|ipad/i.test(device || "") ? "⌘F" : "Ctrl+F";
    }

    /** The same chord in `aria-keyshortcuts` spelling. */
    function primaryFindAria() {
      const device = typeof navigator !== "undefined" ? navigator.platform : "";
      return /darwin|mac|iphone|ipad/i.test(device || "") ? "Meta+F" : "Control+F";
    }

    /** Label shown on the header control and before the catalog reports a binding. */
    function fallbackShortcut() {
      return primaryFindShortcut();
    }

    // `Ctrl/⌘+F` is the one shortcut, identical on the desktop and the Web: the
    // keydown listener in `apply` takes it over only while the document owns
    // focus, a selection, or the last click, and leaves it to the browser
    // everywhere else. It is deliberately not a registered default — the
    // shortcut service keeps Mod+F for the browser on the Web, and any other
    // chord would have to differ between shells, because ui-workspace's
    // `session.fork` already owns primary+alt+F on desktop and primary+shift+F
    // on the Web. The command stays registered with no default so the keyboard
    // reference lists it and anyone can assign their own global chord.
    const FIND_DEFAULTS = {};

    // --------------------------------------------------------------- plugin

    const inject = [
      "slots",
      "locale",
      "shortcuts",
      "documentPreviews",
      "configForms",
      "remote",
      "remote.workspaceFiles",
    ];

    /**
     * Register the header control and the find-in-document command.
     * @param ctx - client root context.
     */
    function apply(ctx) {
      installStyle();
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-doc-find: dictionaries");
      const t = ctx.locale.bind(NS);

      ctx.slots.inject("sidebar.right.tab.document.actions", () =>
        ctx.slots.register(
          {
            name: "sidebar.right.tab.document.actions",
            id: "doc-find",
            locale: NS,
            inject: () => ({
              t: t,
              fallbackShortcut: fallbackShortcut(),
              hooks: { shortcuts: ctx.shortcuts.catalog },
            }),
          },
          DocFindAction,
        ),
      );

      // Install the searchable HTML renderer through the host's public
      // document-previews registry. It outranks the builtin renderer while the
      // plugin is installed; disposing the registration (uninstall, or
      // developer-tools mode turned off, which keeps HTML static) restores the
      // builtin HTML preview untouched.
      const developerTools = ctx.configForms && ctx.configForms.developerTools;
      if (ctx.documentPreviews && developerTools && developerTools.enabled) {
        ctx.effect(() => {
          let dispose = null;
          const sync = () => {
            const enabled = developerTools.enabled.getSnapshot();
            if (enabled && dispose === null) {
              dispose = ctx.documentPreviews.register({
                id: HTML_SEARCH_ID,
                extensions: ["html", "htm"],
                priority: "extension",
                title: () => t("htmlTitle"),
                loading: "bytes-complete",
                wrap: false,
              });
            } else if (!enabled && dispose !== null) {
              dispose();
              dispose = null;
            }
          };
          sync();
          const off = developerTools.enabled.subscribe(sync);
          return () => {
            off();
            if (dispose !== null) {
              dispose();
              dispose = null;
            }
          };
        }, "dsh-doc-find: searchable HTML renderer");
      }

      if (ctx.remote && ctx.remote.workspaceFiles) {
        ctx.slots.inject("sidebar.right.tab.document", () =>
          ctx.slots.register(
            {
              name: "sidebar.right.tab.document",
              key: HTML_SEARCH_ID,
              locale: NS,
              inject: () => ({
                readRelated: (address, relativePath, signal) => {
                  const file = hostFileOf(address);
                  return ctx.remote.workspaceFiles.readBytes(
                    file.sessionId,
                    relativePath,
                    { baseFile: file.path },
                    signal,
                  );
                },
              }),
            },
            HtmlSearchBody,
          ),
        );
      }

      ctx.effect(
        () =>
          ctx.shortcuts.register({
            id: FIND_COMMAND_ID,
            label: () => t("label"),
            aliases: ["find in document", "文档内查找", "查找"],
            defaults: FIND_DEFAULTS,
            regions: ["page", "editable"],
            modals: [],
            resolve: () => {
              const frame = pickFrame();
              if (!frame) return { status: "pass" };
              const controller = finders.get(frame);
              if (!controller) return { status: "pass" };
              return { status: "handled", run: () => controller.open() };
            },
          }),
        "dsh-doc-find: find command",
      );

      ctx.effect(() => {
        if (typeof document === "undefined") return undefined;
        // Any click outside a preview clears the fallback, so a stale click on a
        // document never captures `Ctrl+F` after the focus moved elsewhere.
        const remember = (event) => {
          const target = event.target;
          const frame = target instanceof Element ? frameOf(target) : null;
          lastFrame = frame && finders.has(frame) ? frame : null;
        };
        // `Ctrl/⌘+F` belongs to the document while its text has the focus, a
        // selection, or the last click; everywhere else the event is left to
        // the browser's own find.
        const intercept = (event) => {
          if (event.defaultPrevented || event.isComposing || event.repeat) return;
          if (typeof event.key !== "string" || event.key.toLowerCase() !== "f") return;
          if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
          const frame = focusedFrame();
          if (!frame) return;
          const controller = finders.get(frame);
          if (!controller) return;
          event.preventDefault();
          event.stopPropagation();
          controller.open();
        };
        document.addEventListener("pointerdown", remember, true);
        document.addEventListener("keydown", intercept, true);
        return () => {
          document.removeEventListener("pointerdown", remember, true);
          document.removeEventListener("keydown", intercept, true);
        };
      }, "dsh-doc-find: pointer memory and browser find takeover");
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});
