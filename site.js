/* NEO Tracker website: scroll reveals and the live "this week" chart.
   Everything runs locally; the only data read is data/v1/week.json on this same site. */
(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.add("js");
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lang = doc.lang || "en";

  /* ---------- Reveal on scroll ---------- */
  var revealables = document.querySelectorAll(".sec-head, .feature-copy, .shots, .chart-card, .stats, .log, .promise li");
  if ("IntersectionObserver" in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    revealables.forEach(function (el) { el.classList.add("reveal"); io.observe(el); });
  }

  /* ---------- Language menu: close on outside click / Escape ---------- */
  var menu = document.querySelector(".languages");
  if (menu) {
    document.addEventListener("click", function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); } });
  }

  /* ---------- Light / dark toggle (remembered like the language) ---------- */
  var toggle = document.querySelector(".theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var current = doc.dataset.theme ||
        (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
      var next = current === "light" ? "dark" : "light";
      doc.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch (e) {}
    });
  }

  /* ---------- This week's flybys ---------- */
  var live = document.querySelector("[data-week]");
  var stringsEl = document.getElementById("week-strings");
  if (!live || !stringsEl) return;
  var S = JSON.parse(stringsEl.textContent);
  var chartEl = live.querySelector(".chart");
  var NS = "http://www.w3.org/2000/svg";

  function nf(v, digits) {
    return new Intl.NumberFormat(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
  }
  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmtDate(ms, withYear, utc) {
    var o = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };
    if (withYear) o.year = "numeric";
    if (utc) { o.timeZone = "UTC"; o.timeZoneName = "short"; }
    try { return new Intl.DateTimeFormat(lang, o).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString(); }
  }
  function sizeText(o) { return nf(o.dmin, 0) + "–" + nf(o.dmax, 0) + " m"; }
  function ldText(ld) { return nf(ld, ld < 10 ? 2 : ld < 100 ? 1 : 0) + " LD"; }
  function kmText(km) {
    if (km >= 1e6) return nf(km / 1e6, 2) + " M km";
    return nf(km, 0) + " km";
  }
  function fail() { chartEl.innerHTML = '<p class="status">' + esc(S.week_error) + "</p>"; }

  function parse(data) {
    var out = [];
    var days = data.near_earth_objects || {};
    Object.keys(days).forEach(function (day) {
      days[day].forEach(function (n) {
        var ca = (n.close_approach_data || []).filter(function (c) { return c.orbiting_body === "Earth"; })[0];
        if (!ca) return;
        var m = (n.estimated_diameter || {}).meters || {};
        var ld = parseFloat(ca.miss_distance.lunar), km = parseFloat(ca.miss_distance.kilometers);
        var v = parseFloat(ca.relative_velocity.kilometers_per_second);
        if (!isFinite(ld)) return;
        out.push({
          id: n.id, name: String(n.name || "").replace(/^\((.*)\)$/, "$1").trim(),
          url: /^https:\/\/ssd\.jpl\.nasa\.gov\//.test(n.nasa_jpl_url || "") ? n.nasa_jpl_url : null,
          haz: !!n.is_potentially_hazardous_asteroid,
          ld: ld, km: km, v: v, t: ca.epoch_date_close_approach,
          dmin: m.estimated_diameter_min || 0, dmax: m.estimated_diameter_max || 0
        });
      });
    });
    return out;
  }

  function renderStats(list) {
    var closest = list.reduce(function (a, b) { return b.ld < a.ld ? b : a; });
    var fastest = list.reduce(function (a, b) { return b.v > a.v ? b : a; });
    var haz = list.filter(function (o) { return o.haz; }).length;
    var dl = live.querySelector(".stats");
    dl.innerHTML =
      "<div><dt>" + esc(S.stat_count) + "</dt><dd>" + nf(list.length, 0) + "</dd></div>" +
      "<div><dt>" + esc(S.stat_closest) + "</dt><dd>" + ldText(closest.ld) + "<small>" + esc(closest.name) + "</small></dd></div>" +
      '<div class="haz"><dt>' + esc(S.stat_hazardous) + "</dt><dd>" + nf(haz, 0) + "</dd></div>" +
      "<div><dt>" + esc(S.stat_fastest) + "</dt><dd>" + nf(fastest.v, 1) + '<span class="stat-unit"> km/s</span><small>' + esc(fastest.name) + "</small></dd></div>";
    dl.hidden = false;

    var hl = document.querySelector("[data-live]");
    if (hl) {
      hl.innerHTML = "<b>" + nf(list.length, 0) + "</b> " + esc(S.stat_count) + " · " + esc(S.stat_closest) + " <b>" + ldText(closest.ld) + "</b>";
      hl.hidden = false;
    }
  }

  function renderChart(list) {
    var W = chartEl.clientWidth || 800;
    var narrow = W < 560;
    var dayMS = 86400000;
    var dates = list.map(function (o) { return o.t; });
    var firstDay = Math.floor(Math.min.apply(null, dates) / dayMS) * dayMS;
    var lastDay = Math.floor(Math.max.apply(null, dates) / dayMS) * dayMS;
    var dayCount = Math.round((lastDay - firstDay) / dayMS) + 1;
    var rowH = narrow ? 44 : 40;
    var top = 38, left = narrow ? 62 : 92, right = 18, bottom = 64;
    var plotBottom = top + dayCount * rowH;
    var H = plotBottom + bottom;
    var maxLD = Math.max.apply(null, list.map(function (o) { return o.ld; }));
    var roughStep = Math.max(maxLD, 1) / (narrow ? 3 : 5);
    var magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
    var step = [1, 2, 5, 10].filter(function (v) { return v * magnitude >= roughStep; })[0] * magnitude;
    var limit = Math.ceil(Math.max(maxLD, 1) / step) * step;
    function x(ld) { return left + ld / limit * (W - left - right); }
    function y(o) {
      var day = Math.floor((o.t - firstDay) / dayMS);
      var fraction = (o.t - firstDay - day * dayMS) / dayMS;
      return top + day * rowH + 10 + fraction * (rowH - 20);
    }
    var maxD = Math.max.apply(null, list.map(function (o) { return (o.dmin + o.dmax) / 2; })) || 1;
    function r(o) { return 3 + Math.sqrt((o.dmin + o.dmax) / 2 / maxD) * (narrow ? 6 : 8); }
    var closest = list.reduce(function (a, b) { return b.ld < a.ld ? b : a; });
    var dayFormat = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    var rangeFormat = new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
    live.querySelector('[data-chart-range]').textContent =
      (rangeFormat.formatRange ? rangeFormat.formatRange(new Date(firstDay), new Date(lastDay)) :
        rangeFormat.format(new Date(firstDay)) + ' – ' + rangeFormat.format(new Date(lastDay))) + ' · UTC';

    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
      role: 'group', 'aria-label': S.chart_title, 'aria-describedby': 'chart-help' });
    var now = Date.now();
    var today = Math.floor(now / dayMS) * dayMS;
    for (var i = 0; i < dayCount; i++) {
      var time = firstDay + i * dayMS;
      var rowTop = top + i * rowH;
      if (time === today) el('rect', { x: left, y: rowTop, width: W - left - right, height: rowH, class: 'today-band' }, svg);
      el('line', { x1: left, x2: W - right, y1: rowTop, y2: rowTop, class: 'day-line' }, svg);
      var label = el('text', { x: left - 14, y: rowTop + rowH / 2 + 4, 'text-anchor': 'end', class: 'day-label' + (time === today ? ' is-today' : '') }, svg);
      label.textContent = dayFormat.format(new Date(time));
    }
    el('line', { x1: left, x2: W - right, y1: plotBottom, y2: plotBottom, class: 'axis-line' }, svg);
    for (var tick = 0; tick <= limit + step / 100; tick += step) {
      var X = x(tick);
      el('line', { x1: X, x2: X, y1: top, y2: plotBottom, class: 'distance-line' }, svg);
      var tickLabel = el('text', { x: X, y: plotBottom + 22, 'text-anchor': 'middle', class: 'tick-l' }, svg);
      tickLabel.textContent = nf(tick, step < 1 ? Math.ceil(-Math.log10(step)) : 0);
    }
    var axis = el('text', { x: W - right, y: H - 10, 'text-anchor': 'end', class: 'axis-l' }, svg);
    axis.textContent = S.axis;
    var earth = el('text', { x: left, y: H - 10, class: 'axis-l' }, svg);
    earth.textContent = S.earth;
    var moonX = x(1);
    el('line', { x1: moonX, x2: moonX, y1: top - 8, y2: plotBottom, class: 'moon-line' }, svg);
    var moon = el('text', { x: moonX + 8, y: top - 15, class: 'ref-l' }, svg);
    moon.textContent = S.moon + ' · 1 LD';

    var detail = live.querySelector('.chart-detail');
    var active = null;
    var selected = null;
    function show(group) {
      if (active) { active.classList.remove('on'); active.setAttribute('aria-pressed', 'false'); }
      active = group;
      group.classList.add('on');
      group.setAttribute('aria-pressed', 'true');
      var o = group.__o;
      var name = o.url ? '<a href="' + esc(o.url) + '" rel="noopener">' + esc(o.name) + ' ↗</a>' : esc(o.name);
      detail.innerHTML = '<div class="detail-object"><span>' + esc(S.col_object) + '</span><strong>' + name + '</strong>' +
        (o.haz ? '<small class="detail-hazard">' + esc(S.legend_hazard) + '</small>' : '') + '</div>' +
        '<div><span>' + esc(S.col_date) + '</span><strong>' + esc(fmtDate(o.t, false, true)) + '</strong></div>' +
        '<div><span>' + esc(S.col_distance) + '</span><strong>' + ldText(o.ld) + '</strong><small>' + kmText(o.km) + '</small></div>' +
        '<div><span>' + esc(S.col_speed) + '</span><strong>' + nf(o.v, 1) + ' km/s</strong></div>' +
        '<div><span>' + esc(S.col_size) + '</span><strong>' + sizeText(o) + '</strong></div>';
      detail.hidden = false;
    }

    // Both axes encode feed values. Marker area increases with estimated diameter.
    list.slice().sort(function (a, b) { return a.t - b.t || a.ld - b.ld; }).forEach(function (o) {
      var X = x(o.ld), Y = y(o), R = r(o);
      var group = el('g', { class: 'object' + (o.haz ? ' haz' : '') + (o.t < now ? ' past' : ''),
        tabindex: '0', role: 'button', 'aria-pressed': 'false',
        'aria-label': o.name + ', ' + fmtDate(o.t, false, true) + ', ' + ldText(o.ld) + (o.haz ? ', ' + S.legend_hazard : '') }, svg);
      group.__o = o;
      el('circle', { cx: X, cy: Y, r: Math.max(12, R + 4), class: 'hit-area' }, group);
      el('circle', { cx: X, cy: Y, r: R + 5, class: 'selection-ring' }, group);
      if (o.haz) {
        el('path', { d: 'M' + X + ',' + (Y - R) + 'L' + (X + R) + ',' + Y + 'L' + X + ',' + (Y + R) + 'L' + (X - R) + ',' + Y + 'Z', class: 'dot' }, group);
      } else {
        el('circle', { cx: X, cy: Y, r: R, class: 'dot' }, group);
      }
      group.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') show(group); });
      group.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && selected) show(selected); });
      group.addEventListener('focus', function () { selected = group; show(group); });
      group.addEventListener('click', function () { selected = group; show(group); });
      group.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selected = group; show(group); }
      });
      if (o === closest) selected = group;
    });
    chartEl.replaceChildren(svg);
    show(selected);
  }

  function renderTable(list) {
    var now = Date.now();
    var upcoming = list.filter(function (o) { return o.t >= now; }).sort(function (a, b) { return a.ld - b.ld; }).slice(0, 8);
    if (!upcoming.length) return;
    var rows = upcoming.map(function (o) {
      var name = o.url ? '<a href="' + esc(o.url) + '" rel="noopener">' + esc(o.name) + "</a>" : esc(o.name);
      return "<tr>" +
        '<td class="name">' + name + (o.haz ? '<span class="hz" title="' + esc(S.legend_hazard) + '"></span>' : "") + "</td>" +
        "<td>" + esc(fmtDate(o.t)) + "</td>" +
        '<td class="num">' + ldText(o.ld) + '<span class="sub">' + kmText(o.km) + '</span></td>' +
        '<td class="num">' + nf(o.v, 1) + " km/s</td>" +
        '<td class="num">' + sizeText(o) + "</td></tr>";
    }).join("");
    var wrap = live.querySelector(".table-wrap");
    wrap.querySelector("table").innerHTML =
      "<thead><tr><th scope=\"col\">" + esc(S.col_object) + "</th><th scope=\"col\">" + esc(S.col_date) + "</th><th scope=\"col\">" +
      esc(S.col_distance) + "</th><th scope=\"col\">" + esc(S.col_speed) + "</th><th scope=\"col\">" + esc(S.col_size) + "</th></tr></thead><tbody>" + rows + "</tbody>";
    wrap.hidden = false;
  }

  fetch(live.getAttribute("data-week"), { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      var list = parse(data);
      if (!list.length) return fail();
      renderStats(list);
      renderChart(list);
      renderTable(list);
      if (data.generated_at) {
        live.querySelector("[data-updated]").textContent = S.data_updated.replace("{time}", fmtDate(Date.parse(data.generated_at), true)) + ".";
      }
      var lastW = chartEl.clientWidth, rt;
      function resizeChart() {
        clearTimeout(rt);
        rt = setTimeout(function () { if (chartEl.clientWidth > 0 && Math.abs(chartEl.clientWidth - lastW) > 1) { lastW = chartEl.clientWidth; renderChart(list); } }, 200);
      }
      if ("ResizeObserver" in window) new ResizeObserver(resizeChart).observe(chartEl);
      else window.addEventListener("resize", resizeChart);
    })
    .catch(fail);
})();
