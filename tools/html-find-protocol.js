(function () {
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
        range.setEnd(
          collected.spans[last].node,
          at + needle.length - collected.spans[last].start
        );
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
})();
