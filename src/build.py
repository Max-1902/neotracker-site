#!/usr/bin/env python3
"""Builds the site from src/content.json: English at the root (the App Store
links point there), every other language in its own folder (/de/, /pl/, /pt-br/, ...).

Run from the repo root:  python3 src/build.py
"""
import hashlib
import html
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = json.load(open(os.path.join(ROOT, "src", "content.json"), encoding="utf-8"))
APP_STORE = "https://apps.apple.com/app/id6843668552"
ISSUES = "https://github.com/Max-1902/neotracker-site/issues"
LANGS = list(CONTENT)  # English first
PAGES = ["index.html", "privacy.html", "support.html"]


def version(name):
    """Short content hash, so browsers never mix new pages with an old cached file"""
    return hashlib.sha256(open(os.path.join(ROOT, name), "rb").read()).hexdigest()[:10]


CSS_V, JS_V = version("style.css"), version("site.js")


def folder(lang):
    return "" if lang == "en" else f"{lang.lower()}/"


def href(from_lang, to_lang, page):
    """Relative link from a page in from_lang's folder to page in to_lang's folder"""
    up = "" if from_lang == "en" else "../"
    target = folder(to_lang) + ("" if page == "index.html" else page)
    return (up + target) or "./"


def paragraphs(text):
    """Plain text with blank-line paragraphs and "- " list items -> HTML"""
    out = []
    for block in text.split("\n\n"):
        lines = block.split("\n")
        if all(line.startswith("- ") for line in lines):
            out.append("<ul>" + "".join(f"<li>{html.escape(l[2:])}</li>" for l in lines) + "</ul>")
        else:
            out.append(f"<p>{html.escape(block)}</p>")
    return "\n".join(out)


def links(t, lang):
    return {"privacy": href(lang, lang, "privacy.html"), "support": href(lang, lang, "support.html"), "issues": ISSUES}


def language_menu(lang, page):
    items = []
    for other in LANGS:
        name = CONTENT[other]["name"]
        current = ' aria-current="true"' if other == lang else ""
        items.append(f'<li><a href="{href(lang, other, page)}" hreflang="{other}" lang="{other}" '
                     f'data-lang="{other}"{current}>{name}</a></li>')
    return (f'<details class="languages"><summary aria-label="{CONTENT[lang]["language"]}">'
            f'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.6"/>'
            f'<path d="M2.5 12h19M12 2.5c2.6 2.8 3.9 6 3.9 9.5s-1.3 6.7-3.9 9.5c-2.6-2.8-3.9-6-3.9-9.5s1.3-6.7 3.9-9.5z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
            f'<span>{lang.upper()}</span></summary><ul>{"".join(items)}</ul></details>')


# Root (English) pages send first-time visitors to their browser's language;
# picking a language in the menu is remembered and never overridden
REDIRECT = """<script>
(function () {
  var langs = %s, page = %s, chosen = null;
  try { chosen = localStorage.getItem("lang"); } catch (e) {}
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-lang]");
    if (a) { try { localStorage.setItem("lang", a.getAttribute("data-lang")); } catch (err) {} }
  });
  if (chosen) return;
  var wanted = (navigator.languages || [navigator.language || ""]).map(function (l) { return l.slice(0, 2).toLowerCase(); });
  for (var i = 0; i < wanted.length; i++) {
    if (wanted[i] === "en") return;
    if (langs[wanted[i]]) { location.replace(langs[wanted[i]] + page); return; }
  }
})();
</script>"""

REMEMBER = """<script>
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("a[data-lang]");
  if (a) { try { localStorage.setItem("lang", a.getAttribute("data-lang")); } catch (err) {} }
});
</script>"""


ICONS = {
    "account": '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/><path d="M4.5 20c1.3-3.4 4.1-5 7.5-5s6.2 1.6 7.5 5"/><path d="M4 4l16 16"/>',
    "track": '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6L12 3z"/><path d="M8.8 12.2l2.2 2.2 4.4-4.6"/>',
    "free": '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v8h14v-8M12 8.5v12M12 8.5c-1.5-3.5-5.5-4-5.5-1.5 0 1.6 2.6 1.5 5.5 1.5zM12 8.5c1.5-3.5 5.5-4 5.5-1.5 0 1.6-2.6 1.5-5.5 1.5z"/>',
}
# "{lang}/" pictures are the App Store screens in each page's language; the others have no App Store screen and stay English
SHOTS = [["{lang}/neo-sky.webp", "{lang}/neo-saturn.webp"], ["{lang}/neo-list.webp", "{lang}/neo-detail.webp"],
         ["neo-orbit.webp", "{lang}/neo-impact.webp"], ["{lang}/neo-tonight.webp", "{lang}/neo-orion.webp"], ["neo-news.webp"]]
THEME_ICONS = ('<svg class="icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
               '<svg class="icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>')
FEATURE_IDS = ["sky", "approaches", "lab", "tonight", "news"]
LOGO = ('<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="5.2" fill="currentColor"/>'
        '<ellipse cx="16" cy="16" rx="14" ry="6.2" transform="rotate(-28 16 16)" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".55"/>'
        '<circle cx="27.6" cy="9.6" r="2.1" fill="var(--amber)"/></svg>')


def page(lang, name, title, description, main, head_band=""):
    t = CONTENT[lang]
    up = "" if lang == "en" else "../"
    home_href = href(lang, lang, 'index.html')
    on_home = name == "index.html"
    section = (lambda frag: f"#{frag}") if on_home else (lambda frag: f"{home_href}#{frag}")
    alternates = "\n".join(f'<link rel="alternate" hreflang="{o}" href="{href(lang, o, name)}">' for o in LANGS)
    # browser language (first two letters) -> folder; Portuguese browsers get the Brazilian pages
    folders = {o[:2].lower(): folder(o) for o in LANGS if o != "en"}
    script = (REDIRECT % (json.dumps(folders), json.dumps("" if on_home else name))) if lang == "en" else REMEMBER
    current = lambda n: ' aria-current="page"' if n == name else ""
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#FAFAFA" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0B0D12" media="(prefers-color-scheme: dark)">
<script>try {{ var th = localStorage.getItem("theme"); if (th) document.documentElement.dataset.theme = th; }} catch (e) {{}}</script>
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(description)}">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(description)}">
<meta property="og:image" content="https://max-1902.github.io/neotracker-site/icon.png">
<link rel="icon" href="{up}icon.png">
<link rel="apple-touch-icon" href="{up}icon.png">
<link rel="preload" href="{up}fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{up}style.css?v={CSS_V}">
{alternates}
<link rel="alternate" hreflang="x-default" href="{href(lang, 'en', name)}">
{script}
</head>
<body class="{'home' if on_home else 'doc'}">
<a class="skip" href="#main">{html.escape(t.get("skip", "Skip to content"))}</a>
<header class="top">
  <a class="brand" href="{home_href}">{LOGO}<span>NEO Tracker</span></a>
  <nav aria-label="NEO Tracker">
    <a class="opt" href="{section('features')}">{t["nav_features"]}</a>
    <a class="opt" href="{section('week')}">{t["nav_week"]}</a>
    <a href="{href(lang, lang, 'privacy.html')}"{current('privacy.html')}>{t["nav_privacy"]}</a>
    <a href="{href(lang, lang, 'support.html')}"{current('support.html')}>{t["nav_support"]}</a>
    {language_menu(lang, name)}
    <button class="theme-toggle" type="button" aria-label="{html.escape(t["theme"])}" title="{html.escape(t["theme"])}">{THEME_ICONS}</button>
  </nav>
</header>
<div class="night">
{head_band}
</div>
<main id="main">
{main}
</main>
<footer class="foot">
  <div class="foot-in">
    <a class="brand" href="{home_href}">{LOGO}<span>NEO Tracker</span></a>
    <p class="foot-links"><a href="{href(lang, lang, 'privacy.html')}">{t["privacy_title"]}</a><a href="{href(lang, lang, 'support.html')}">{t["support_title"]}</a><a href="{ISSUES}">{t["footer_issues"]}</a></p>
    <p class="foot-note">{html.escape(t["footer"])}</p>
  </div>
</footer>
<script src="{up}site.js?v={JS_V}" defer></script>
</body>
</html>
"""


def phone(up, img, alt, cls="phone", eager=False):
    loading = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return (f'<figure class="{cls}"><img src="{up}images/{img}" alt="{html.escape(alt)}" width="600" height="1224" '
            f'{loading} decoding="async"></figure>')


def home_band(lang):
    t = CONTENT[lang]
    up = "" if lang == "en" else "../"
    return f"""<section class="hero">
  <div class="hero-copy">
    <p class="eyebrow"><span class="pulse" aria-hidden="true"></span>{html.escape(t["hero_eyebrow"])}</p>
    <h1>{t["hero_title"]}</h1>
    <p class="lead">{html.escape(t["home_lead"])}</p>
    <div class="cta">
      <a class="store" href="{APP_STORE}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.8 1.3 10.3.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.2zM13.9 4.9c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.5-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.4z" fill="currentColor"/></svg><span><small>{html.escape(t["free_iphone"])}</small>{html.escape(t["soon"])}</span></a>
      <a class="ghost" href="#week">{html.escape(t["hero_cta"])} <span aria-hidden="true">↓</span></a>
    </div>
    <p class="hero-live" data-live hidden></p>
  </div>
  <div class="hero-art" aria-hidden="false">
    <svg class="orbit" viewBox="0 0 600 600" aria-hidden="true">
      <ellipse cx="300" cy="300" rx="285" ry="118" transform="rotate(-24 300 300)"/>
      <ellipse cx="300" cy="300" rx="230" ry="88" transform="rotate(-24 300 300)" class="o2"/>
      <g class="spin"><circle cx="560" cy="185" r="6" class="rock"/></g>
    </svg>
    {phone(up, f"{lang.lower()}/neo-list.webp", "", "phone back")}
    {phone(up, f"{lang.lower()}/neo-sky.webp", t["hero_alt"], "phone front", eager=True)}
  </div>
</section>"""


def home(lang):
    t = CONTENT[lang]
    up = "" if lang == "en" else "../"
    strings = {k: t[k] for k in ("week_loading", "week_error", "stat_count", "stat_closest", "stat_hazardous", "stat_fastest",
                                 "earth", "moon", "geo", "axis", "col_object", "col_date", "col_distance", "col_speed",
                                 "col_size", "data_updated", "legend_hazard", "chart_title", "chart_help", "week_title")}
    features = []
    for i, (fid, f, shots) in enumerate(zip(FEATURE_IDS, t["features"], SHOTS)):
        kicker, title, text, *alts = f
        phones = "".join(phone(up, img.format(lang=lang.lower()), alt) for img, alt in zip(shots, alts))
        features.append(f"""<article class="feature{' flip' if i % 2 else ''}" id="f-{fid}">
  <div class="feature-copy">
    <p class="kicker">{html.escape(kicker)}</p>
    <h3>{html.escape(title)}</h3>
    <p>{html.escape(text)}</p>
  </div>
  <div class="shots n{len(shots)}">{phones}</div>
</article>""")
    sources = "\n".join(f'<li><span class="mono">{html.escape(a)}</span><span>{html.escape(b)}</span></li>' for a, b in t["sources"])
    promises = "\n".join(f'<li><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[k]}</svg><h3>{html.escape(a)}</h3><p>{html.escape(b)}</p></li>'
                         for k, (a, b) in zip(("account", "track", "free"), t["promises"]))
    return f"""<section class="week" id="week" aria-labelledby="week-title">
  <div class="wrap">
    <header class="sec-head">
      <p class="kicker"><span class="pulse" aria-hidden="true"></span>{html.escape(t["week_kicker"])}</p>
      <h2 id="week-title">{html.escape(t["week_title"])}</h2>
      <p class="sec-lead">{html.escape(t["week_lead"])}</p>
    </header>
    <div class="live" data-week="{up}data/v1/week.json">
      <dl class="stats" hidden></dl>
      <div class="chart-card">
        <div class="chart-heading">
          <h3>{html.escape(t["chart_title"])}</h3>
          <p data-chart-range></p>
        </div>
        <div class="chart"><p class="status">{html.escape(t["week_loading"])}</p></div>
        <p class="chart-help" id="chart-help">{html.escape(t["chart_help"])}</p>
        <div class="chart-detail" hidden></div>
        <ul class="legend">
          <li><span class="sw haz"></span>{html.escape(t["legend_hazard"])}</li>
          <li><span class="sw"></span>{html.escape(t["legend_other"])}</li>
          <li><span class="sw size"></span>{html.escape(t["legend_size"])}</li>
        </ul>
        <p class="chart-unit">{html.escape(t["week_unit"])}</p>
      </div>
      <div class="table-wrap" hidden>
        <h3>{html.escape(t["table_title"])}</h3>
        <div class="scroll"><table></table></div>
      </div>
      <p class="fine"><span data-updated></span> {html.escape(t["week_note"])}</p>
    </div>
  </div>
  <script type="application/json" id="week-strings">{json.dumps(strings, ensure_ascii=False).replace("</", "<\\/")}</script>
</section>

<section class="features" id="features" aria-labelledby="features-title">
  <div class="wrap">
    <header class="sec-head">
      <p class="kicker">{html.escape(t["features_kicker"])}</p>
      <h2 id="features-title">{html.escape(t["features_title"])}</h2>
      <p class="sec-lead">{html.escape(t["features_lead"])}</p>
    </header>
    {chr(10).join(features)}
  </div>
</section>

<section class="sources" aria-labelledby="data-title">
  <div class="wrap split">
    <header class="sec-head">
      <p class="kicker">{html.escape(t["data_kicker"])}</p>
      <h2 id="data-title">{html.escape(t["data_title"])}</h2>
      <p class="sec-lead">{html.escape(t["data_lead"])}</p>
    </header>
    <ul class="log">{sources}</ul>
  </div>
</section>

<section class="promise" aria-labelledby="promise-title">
  <div class="wrap">
    <h2 id="promise-title">{html.escape(t["promise_title"])}</h2>
    <ul>{promises}</ul>
    <p class="meta">{html.escape(t["app_languages"])}</p>
  </div>
</section>"""


def doc_band(title, lead, meta=""):
    return f"""<section class="doc-head">
  <h1>{title}</h1>
  <p class="lead">{html.escape(lead)}</p>
  {meta}
</section>"""


def privacy(lang):
    t = CONTENT[lang]
    sections = [f"<section><h2>{html.escape(title)}</h2>\n{paragraphs(text)}</section>" for title, text in t["privacy_sections"]]
    sections.append(f'<section><h2>{t["website_title"]}</h2>\n<p>{html.escape(t["website_text"])}</p></section>')
    sections.append(f'<section><h2>{t["contact_title"]}</h2>\n<p>{t["contact_text"].format(**links(t, lang))}</p></section>')
    note = f'<p class="note">{html.escape(t["translation_note"])}</p>' if t["translation_note"] else ""
    return f"""<div class="prose">
{note}
{chr(10).join(sections)}
</div>"""


def support(lang):
    t = CONTENT[lang]
    faq = "\n".join(f"<h3>{html.escape(q)}</h3>\n<p>{a.format(**links(t, lang))}</p>" for q, a in t["faq"])
    return f"""<div class="prose">
<section class="card">
<h2>{t["contact_title"]}</h2>
<p>{t["support_contact"].format(**links(t, lang))}</p>
</section>
<section>
<h2>{t["faq_title"]}</h2>
{faq}
</section>
</div>"""


def write(path, text):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(text)


for lang in LANGS:
    t = CONTENT[lang]
    write(folder(lang) + "index.html", page(lang, "index.html", t["home_title"], t["home_description"], home(lang), home_band(lang)))
    write(folder(lang) + "privacy.html", page(lang, "privacy.html", f'{t["privacy_title"]} – NEO Tracker', t["privacy_intro"], privacy(lang),
                                              doc_band(t["privacy_title"], t["privacy_intro"], f'<p class="meta">{t["updated"]}</p>')))
    write(folder(lang) + "support.html", page(lang, "support.html", f'{t["support_title"]} – NEO Tracker', t["support_lead"], support(lang),
                                              doc_band(t["support_title"], t["support_lead"])))

# Old address of the German privacy policy, given out before the site had language folders
write("datenschutz.html", """<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Datenschutzerklärung – NEO Tracker</title>
<link rel="canonical" href="de/privacy.html"><meta http-equiv="refresh" content="0; url=de/privacy.html"></head>
<body><p><a href="de/privacy.html">Datenschutzerklärung</a></p></body></html>
""")
print("built", len(LANGS), "languages")
