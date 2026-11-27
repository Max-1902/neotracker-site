/* NEO Tracker website: starfield, scroll reveals and the live "this week" chart.
   Everything runs locally; the only data read is data/v1/week.json on this same site. */
(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.add("js");
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lang = doc.lang || "en";

  /* ---------- Starfield ---------- */
  function starfield(canvas) {
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var stars = [], w = 0, h = 0, dpr = 1, running = false, visible = true, rock = null, t0 = performance.now();

    function seed() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(w * h / 2600);
      stars = [];
      for (var i = 0; i < n; i++) {
        var big = Math.random() < 0.06;
        stars.push({
          x: Math.random() * w, y: Math.random() * h,
          r: big ? 0.9 + Math.random() * 0.9 : 0.25 + Math.random() * 0.7,
          a: big ? 0.7 + Math.random() * 0.3 : 0.25 + Math.random() * 0.5,
          tw: Math.random() * Math.PI * 2, sp: 0.4 + Math.random() * 1.4,
          warm: Math.random() < 0.18
        });
      }
    }

    function newRock(now) {
      var fromLeft = Math.random() < 0.5;
      rock = {
        x: fromLeft ? -40 : w + 40, y: h * (0.08 + Math.random() * 0.5),
        vx: (fromLeft ? 1 : -1) * (w / 9000), vy: h / 30000 * (0.5 + Math.random()),
        born: now
      };
    }

    function draw(now) {
      var t = (now - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var a = reduced ? s.a : s.a * (0.72 + 0.28 * Math.sin(t * s.sp + s.tw));
        ctx.globalAlpha = a;
        ctx.fillStyle = s.warm ? "#ffe2b8" : "#dfe8ff";
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (reduced) return;
      if (!rock) newRock(now);
      var dt = now - rock.born;
      var x = rock.x + rock.vx * dt, y = rock.y + rock.vy * dt;
      var tail = 140, tx = x - rock.vx * tail * 9, ty = y - rock.vy * tail * 9;
      var g = ctx.createLinearGradient(tx, ty, x, y);
      g.addColorStop(0, "rgba(255,179,71,0)"); g.addColorStop(1, "rgba(255,190,110,.55)");
      ctx.strokeStyle = g; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = "#ffd59a"; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 6.2832); ctx.fill();
      if (x < -200 || x > w + 200 || y > h + 50) newRock(now + 4000 + Math.random() * 6000);
    }

    function loop(now) {
      if (!running) return;
      draw(now);
      requestAnimationFrame(loop);
    }
    function update() {
      var go = visible && !document.hidden && !reduced;
      if (go && !running) { running = true; requestAnimationFrame(loop); }
      if (!go) { running = false; if (reduced) draw(performance.now()); }
    }

    seed(); draw(performance.now());
    var rt;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { seed(); draw(performance.now()); }, 150); });
    document.addEventListener("visibilitychange", update);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; update(); }).observe(canvas);
    }
    update();
  }
  var canvas = document.querySelector(".stars");
  if (canvas) starfield(canvas);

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

  /* ---------- This week's flybys ---------- */
  var live = document.querySelector("[data-week]");
  var stringsEl = document.getElementById("week-strings");
  if (!live || !stringsEl) return;
  var S = JSON.parse(stringsEl.textContent);
  var chartEl = live.querySelector(".chart");
  var NS = "http://www.w3.org/2000/svg";
  var KM_PER_LD = 384400;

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
  function fmtDate(ms, withYear) {
    var o = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };
    if (withYear) o.year = "numeric";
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

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

  function renderStats(list) {
    var closest = list.reduce(function (a, b) { return b.ld < a.ld ? b : a; });
    var fastest = list.reduce(function (a, b) { return b.v > a.v ? b : a; });
    var haz = list.filter(function (o) { return o.haz; }).length;
    var dl = live.querySelector(".stats");
    dl.innerHTML =
      "<div><dt>" + esc(S.stat_count) + "</dt><dd>" + nf(list.length, 0) + "</dd></div>" +
      "<div><dt>" + esc(S.stat_closest) + "</dt><dd>" + ldText(closest.ld) + "<small>" + esc(closest.name) + "</small></dd></div>" +
      '<div class="haz"><dt>' + esc(S.stat_hazardous) + "</dt><dd>" + nf(haz, 0) + "</dd></div>" +
      "<div><dt>" + esc(S.stat_fastest) + "</dt><dd>" + nf(fastest.v, 1) + "<small>km/s · " + esc(fastest.name) + "</small></dd></div>";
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
    var H = narrow ? 340 : 320;
    var padL = narrow ? 38 : 70, padR = 14, top = 34, bottom = 46;
    // Start just inside the closest pass, but always keep the Moon on the chart
    var closestLD = Math.min.apply(null, list.map(function (o) { return o.ld; }));
    var minLD = Math.min(0.5, closestLD / 1.6), maxLD = Math.max(200, Math.max.apply(null, list.map(function (o) { return o.ld; })) * 1.1);
    var lx0 = Math.log10(minLD), lx1 = Math.log10(maxLD);
    function x(ld) { return padL + (Math.log10(Math.max(ld, minLD)) - lx0) / (lx1 - lx0) * (W - padL - padR); }
    var bandTop = top + 10, bandH = H - top - bottom - 20;
    var maxD = Math.max.apply(null, list.map(function (o) { return o.dmax; })) || 1;
    function r(o) { return 2.6 + Math.sqrt(((o.dmin + o.dmax) / 2) / maxD) * (narrow ? 9 : 13); }

    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, "aria-hidden": "true" });
    var defs = el("defs", {}, svg);
    var grad = el("radialGradient", { id: "earthg", cx: "35%", cy: "35%" }, defs);
    el("stop", { offset: "0%", "stop-color": "#9fd0ff" }, grad);
    el("stop", { offset: "60%", "stop-color": "#2c6fd6" }, grad);
    el("stop", { offset: "100%", "stop-color": "#0c2a66" }, grad);

    // ticks
    [0.1, 1, 10, 100, 1000].forEach(function (v) {
      if (v < minLD || v > maxLD) return;
      var X = x(v);
      el("line", { x1: X, x2: X, y1: top, y2: H - bottom, class: "tick" }, svg);
      var tl = el("text", { x: X, y: H - bottom + 18, "text-anchor": "middle", class: "tick-l" }, svg);
      tl.textContent = nf(v, v < 1 ? 1 : 0);
    });
    var ax = el("text", { x: W - padR, y: H - 8, "text-anchor": "end", class: "axis-l" }, svg);
    ax.textContent = S.axis;

    // Earth at the left edge
    var ex = narrow ? 16 : 30;
    el("circle", { cx: ex, cy: bandTop + bandH / 2, r: narrow ? 11 : 17, class: "earth" }, svg);
    var et = el("text", { x: ex, y: bandTop + bandH / 2 + (narrow ? 28 : 36), "text-anchor": "middle", class: "tick-l" }, svg);
    et.textContent = S.earth;

    // References: geostationary orbit and the Moon
    [[42164 / KM_PER_LD, narrow ? "GEO" : S.geo], [1, S.moon]].forEach(function (ref, i) {
      if (ref[0] < minLD) return;
      var X = x(ref[0]);
      el("line", { x1: X, x2: X, y1: top - 8, y2: H - bottom, class: "ref" }, svg);
      var lt = el("text", { x: X + (i ? 6 : -6), y: top - 14, "text-anchor": i ? "start" : "end", class: "ref-l" }, svg);
      lt.textContent = ref[1];
    });
    el("circle", { cx: x(1), cy: top - 8, r: 4.5, fill: "#d9dde8" }, svg);

    // Dots: biggest first so small ones stay on top
    var now = Date.now();
    var sorted = list.slice().sort(function (a, b) { return b.dmax - a.dmax; });
    var dots = [];
    sorted.forEach(function (o) {
      var c = el("circle", {
        cx: x(o.ld).toFixed(1), cy: (bandTop + 8 + hash(o.id) * (bandH - 16)).toFixed(1), r: r(o).toFixed(1),
        class: "dot" + (o.haz ? " haz" : "") + (o.t < now ? " past" : "")
      }, svg);
      c.__o = o;
      dots.push(c);
    });

    chartEl.innerHTML = "";
    chartEl.appendChild(svg);
    var tip = document.createElement("div");
    tip.className = "tip"; tip.hidden = true;
    chartEl.appendChild(tip);

    var active = null;
    function show(c) {
      if (active) active.classList.remove("on");
      active = c; c.classList.add("on");
      var o = c.__o;
      tip.innerHTML = "<b>" + esc(o.name) + "</b>" + esc(fmtDate(o.t)) + "<br>" +
        esc(S.col_distance) + ": " + ldText(o.ld) + " · " + kmText(o.km) + "<br>" +
        esc(S.col_speed) + ": " + nf(o.v, 1) + " km/s<br>" +
        esc(S.col_size) + ": " + sizeText(o) +
        (o.haz ? '<br><span class="tag">' + esc(S.legend_hazard) + "</span>" : "");
      tip.hidden = false;
      var cx = +c.getAttribute("cx"), cy = +c.getAttribute("cy"), tw = tip.offsetWidth, th = tip.offsetHeight;
      var left = Math.min(Math.max(cx - tw / 2, 0), W - tw);
      var topY = cy - th - 16 < 0 ? cy + 18 : cy - th - 16;
      tip.style.left = left + "px"; tip.style.top = topY + "px";
    }
    function hide() { tip.hidden = true; if (active) active.classList.remove("on"); active = null; }
    svg.addEventListener("pointerover", function (e) { if (e.target.__o) show(e.target); });
    svg.addEventListener("pointerout", function (e) { if (e.target.__o && e.pointerType === "mouse") hide(); });
    svg.addEventListener("click", function (e) { if (e.target.__o) show(e.target); else hide(); });
    document.addEventListener("click", function (e) { if (!chartEl.contains(e.target)) hide(); });
  }

  function renderTable(list) {
    var now = Date.now();
    var upcoming = list.filter(function (o) { return o.t >= now; }).sort(function (a, b) { return a.ld - b.ld; }).slice(0, 8);
    if (!upcoming.length) return;
    var maxLog = Math.log10(Math.max.apply(null, upcoming.map(function (o) { return o.ld; })) + 1);
    var rows = upcoming.map(function (o) {
      var name = o.url ? '<a href="' + esc(o.url) + '" rel="noopener">' + esc(o.name) + "</a>" : esc(o.name);
      var w = Math.max(6, 100 - Math.log10(o.ld + 1) / maxLog * 85);
      return "<tr>" +
        '<td class="name">' + name + (o.haz ? '<span class="hz" title="' + esc(S.legend_hazard) + '"></span>' : "") + "</td>" +
        "<td>" + esc(fmtDate(o.t)) + "</td>" +
        '<td class="num">' + ldText(o.ld) + '<span class="sub">' + kmText(o.km) + '</span><span class="bar" style="width:' + w.toFixed(0) + '%"></span></td>' +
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
      window.addEventListener("resize", function () {
        clearTimeout(rt);
        rt = setTimeout(function () { if (Math.abs(chartEl.clientWidth - lastW) > 30) { lastW = chartEl.clientWidth; renderChart(list); } }, 200);
      });
    })
    .catch(fail);
})();
