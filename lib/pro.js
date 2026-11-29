/* "Pro" layout: reorganises what app.js has already rendered. It only MOVES existing nodes (never clones
   or rewrites them), and keeps them inside their containers, so every click handler keeps working.
   If something it looks for is missing, that part is left as app.js drew it. */
(function () {
  "use strict";
  var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  var GROUPS = [
    ["study", "Study", ["", "apply", "learn", "mastery"]],
    ["practise", "Practise", ["cards", "games", "mock", "review"]],
    ["ref", "Reference", ["sheet", "names", "vocab", "extra"]]
  ];

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function stored(k) { try { return localStorage.getItem(k) === "1"; } catch (e) { return false; } }
  function store(k, v) { try { localStorage.setItem(k, v ? "1" : "0"); } catch (e) {} }

  /* Run fn now and after every change app.js makes to node, ignoring our own changes. */
  function watch(node, opts, fn) {
    if (!node) return;
    var mo = new MutationObserver(run);
    function run() {
      mo.disconnect();
      try { fn(node); } catch (e) { if (window.console) console.warn("pro.js:", e); }
      mo.observe(node, opts);
    }
    run();
  }

  function fold(title, key, nodes) {
    var d = make("details", "pro-more");
    d.appendChild(make("summary", "", title));
    nodes.forEach(function (n) { d.appendChild(n); });
    d.open = stored(key);
    d.addEventListener("toggle", function () { store(key, d.open); });
    return d;
  }

  /* ---------- Home ---------- */
  function course() { return (window.GEO && window.GEO.course) || {}; }

  /* Whole days until a badge date such as "Up next · 18 Dec"; null if there is none or it has passed. */
  function daysTo(text) {
    var m = /(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.exec(text || "");
    if (!m) return null;
    var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var d = new Date(now.getFullYear(), MONTHS.indexOf(m[2].toLowerCase()), +m[1]);
    if (today - d > 180 * 864e5) d.setFullYear(d.getFullYear() + 1);
    var n = Math.round((d - today) / 864e5);
    return n < 0 ? null : n;
  }

  function nextCard(home) {
    var ts = (course().tests || []).filter(function (t) { return /up next/i.test(t.badge || ""); })[0];
    if (!ts) return null;
    var tile = $('.tile[data-go="test-' + ts.id + '"]', home);
    if (!tile) return null;
    var days = daysTo(ts.badge);
    /* the date has passed: do not keep calling it the next test */
    if (days === null && /\d/.test(ts.badge)) return null;
    tile.classList.add("pro-isnext");
    var tc = (tile.className.match(/\btc\d\b/) || [""])[0];
    var card = make("div", "pro-next " + tc), left = make("div");
    left.appendChild(make("div", "pro-kicker", "Next test"));
    left.appendChild(make("h2", "", ts.title));
    var st = $$(".st", tile).pop();
    left.appendChild(make("p", "", st ? st.textContent : ""));
    card.appendChild(left);
    if (days !== null) {
      var box = make("div", "pro-days");
      box.appendChild(make("b", "", String(days)));
      box.appendChild(make("span", "", days === 0 ? "it is today" : days === 1 ? "day left" : "days left"));
      card.appendChild(box);
    }
    var fill = $(".pb i", tile), meter = make("div", "pro-meter"), i = make("i");
    i.style.width = fill ? fill.style.width : "0%";
    meter.appendChild(i);
    card.appendChild(meter);
    var go = make("button", "btn pro-go", "Open " + ts.title.split(" · ")[0] + " →");
    go.setAttribute("data-go", "test-" + ts.id); /* handled by app.js's click listener on #v-home */
    card.appendChild(go);
    return card;
  }

  function home(root) {
    var hero = $(":scope > .hero", root);
    if (!hero || hero.getAttribute("data-pro")) return;
    hero.setAttribute("data-pro", "1");

    $$('.tile[data-go^="test-"]', root).forEach(function (t) {
      var b = $(".tn", t);
      if (b && /done/i.test(b.textContent)) t.classList.add("pro-isdone");
    });

    var next = $(":scope > .nexttest", root) || nextCard(root);
    var anchor = hero;
    function place(n) { if (n) { root.insertBefore(n, anchor.nextSibling); anchor = n; } }
    place(next);
    /* app.js draws these buttons inside the XP card; they are the "continue" actions, so lift them out */
    place($(".startbig", root));
    var upNext = $(".tile.pro-isnext", root), nextId = upNext ? upNext.getAttribute("data-go").replace("test-", "") : "";
    $$(":scope > .pt-cta", root).forEach(function (c) {
      /* only the next test's study path stays a solid button */
      if (nextId && c.getAttribute("data-go") !== "study-" + nextId) c.classList.add("pro-sec");
      place(c);
    });
    $$(':scope > .card', root).filter(function (c) { return $('[data-go$="-mastery"]', c); }).forEach(place);
    var goal = $(".goal", root);
    place(goal && goal.closest(".card"));

    var exam = $('[data-go="exam"]', root), grid = exam && exam.closest(".grid");
    if (grid) {
      var h = grid.previousElementSibling;
      if (h && h.tagName === "H2") h.hidden = true; /* the heading becomes the fold's title */
      root.appendChild(fold("Whole course: exam practice, review, dictionary", "pro.course", [grid]));
    }
    var sync = $("#syncbox", root), data = sync && sync.closest(".card");
    if (data) {
      var t = $(":scope > h2", data);
      if (t) t.hidden = true;
      root.appendChild(fold("Your data: sync and reset", "pro.data", [data]));
    }
  }

  /* ---------- Test page ---------- */
  function testView(root) {
    var hero = $(":scope > .hero", root);
    if (!hero || hero.getAttribute("data-pro")) return;
    hero.setAttribute("data-pro", "1");
    var cta = $(":scope > .pt-cta", root);
    if (cta) root.insertBefore(cta, hero.nextSibling);
    var tiles = $(":scope > .tiles", root);
    if (!tiles) return;
    var planned = $$(":scope > .tile.planned", tiles);
    if (planned.length && planned.length < tiles.children.length) {
      var box = make("div", "tiles");
      planned.forEach(function (p) { box.appendChild(p); });
      root.insertBefore(fold("Coming later (" + planned.length + ")", "pro.planned", [box]), tiles.nextSibling);
    }
  }

  /* ---------- tabs: Study / Practise / Reference ---------- */
  var lastSel = null;

  function groupOf(h) {
    var v = h.replace(/^t\d+-?/, "");
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][2].indexOf(v) >= 0) return GROUPS[i][0];
    return "study";
  }
  function openGroup(nav, g) {
    $$(".pro-seg button", nav).forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-g") === g ? "true" : "false"); });
    $$(".pro-grp", nav).forEach(function (d) { d.hidden = d.getAttribute("data-g") !== g; });
  }
  function buildGroups(nav, tabs) {
    var seg = make("div", "pro-seg");
    nav.appendChild(seg);
    GROUPS.forEach(function (g) {
      var mine = tabs.filter(function (b) { return groupOf(b.getAttribute("data-h")) === g[0]; });
      if (!mine.length) return;
      var head = make("button", "", g[1]);
      head.type = "button";
      head.setAttribute("data-g", g[0]);
      var dot = make("i", "pro-dot");
      dot.hidden = true;
      head.appendChild(dot);
      /* only shows that group's tabs; it does not navigate */
      head.addEventListener("click", function () { openGroup(nav, g[0]); });
      seg.appendChild(head);
      var row = make("div", "pro-grp");
      row.setAttribute("data-g", g[0]);
      mine.forEach(function (b) { row.appendChild(b); });
      nav.appendChild(row);
    });
  }
  function tabs(nav) {
    var all = $$(".tab", nav);
    var topic = all.length > 0 && /^t\d+/.test(all[0].getAttribute("data-h"));
    nav.classList.toggle("pro-grouped", topic);
    if (!topic) { lastSel = null; return; }
    var fresh = !$(".pro-seg", nav);
    if (fresh) buildGroups(nav, all);
    var sel = $('.tab[aria-selected="true"]', nav) || all[0], h = sel.getAttribute("data-h");
    if (fresh || h !== lastSel) {
      lastSel = h;
      openGroup(nav, groupOf(h));
      var row = sel.parentNode;
      row.scrollLeft = Math.max(0, sel.offsetLeft - (row.clientWidth - sel.offsetWidth) / 2);
    }
    /* keep the "answers waiting" signal visible when the Review tab's group is closed */
    var badge = $("#rbadge", nav), dot = $('.pro-seg [data-g="practise"] .pro-dot', nav);
    if (dot) dot.hidden = !badge || badge.hidden;
  }

  /* ---------- literal <sub> / <sup> in lesson text ---------- */
  /* lib/lecture-lib.js escapes these, so students see the tags. Only an exact, attribute-free
     <sub>text</sub> or <sup>text</sup> pair is turned into an element; the text stays plain text. */
  var PAIR = /<(su[bp])>([^<>]*)<\/\1>/g;
  var SKIP = "script,style,textarea,select,option,title,svg";

  function fixText(node) {
    var s = node.nodeValue, p = node.parentElement, m, at = 0, frag = null;
    if (!p || s.indexOf("<su") < 0 || p.closest(SKIP)) return;
    PAIR.lastIndex = 0;
    while ((m = PAIR.exec(s))) {
      if (!frag) frag = document.createDocumentFragment();
      frag.appendChild(document.createTextNode(s.slice(at, m.index)));
      frag.appendChild(make(m[1], "", m[2]));
      at = PAIR.lastIndex;
    }
    if (!frag) return;
    frag.appendChild(document.createTextNode(s.slice(at)));
    p.replaceChild(frag, node);
  }
  function fixTags(root) {
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1 || root.textContent.indexOf("<su") < 0) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found = [], n;
    while ((n = walker.nextNode())) found.push(n);
    found.forEach(fixText);
  }
  function subscripts() {
    fixTags(document.body);
    new MutationObserver(function (list) {
      list.forEach(function (r) {
        if (r.type === "characterData") fixText(r.target);
        else Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.isConnected) fixTags(n); });
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- header ---------- */
  function header() {
    var brand = $(".brand"), top = $(".top");
    if (brand && !$(".pro-switch", brand)) {
      var sw = make("span", "pro-switch");
      sw.setAttribute("role", "group");
      sw.setAttribute("aria-label", "Version of the site");
      var pro = make("span", "", "Pro");
      pro.setAttribute("aria-current", "page");
      var simple = make("a", "", "Simple");
      simple.href = "./simple.html";
      sw.appendChild(pro);
      sw.appendChild(simple);
      brand.insertBefore(sw, $(".hud", brand));
    }
    if (top && window.ResizeObserver) {
      new ResizeObserver(function () {
        /* the open formula panel is not counted: it would push every scroll target far down */
        var fx = $("#fxpanel");
        if (!fx || fx.hidden) document.documentElement.style.setProperty("--pro-hdr", top.offsetHeight + "px");
      }).observe(top);
    }
  }

  function boot() {
    header();
    try { subscripts(); } catch (e) { if (window.console) console.warn("pro.js:", e); }
    watch(document.getElementById("v-home"), { childList: true }, home);
    watch(document.getElementById("v-test"), { childList: true }, testView);
    watch(document.getElementById("tabs"), { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected", "hidden"] }, tabs);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
