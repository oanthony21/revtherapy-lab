#!/usr/bin/env python3
"""Rev.Therapy Garage Lab: builds one page per article from data/articles/*.json.

Usage:  python3 build.py
Output: <slug>/index.html for each article, index.html (landing page with
        category filters), sitemap.xml, robots.txt.
Animated diagrams live in partials/<visual>.svg and are inlined into the page;
assets/lab.js drives them. Share images live in img/<slug>/.
"""
import json, glob, os, html, datetime, re, hashlib

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = json.load(open(os.path.join(ROOT, "site.json"), encoding="utf-8"))
CATS = SITE["categories"]
E = lambda s: html.escape(str(s), quote=True)
# version tag from the file's content, so visitors never see new HTML with an old cached stylesheet or script
VER = lambda f: hashlib.md5(open(os.path.join(ROOT, "assets", f), "rb").read()).hexdigest()[:8]


def load_articles():
    arts = []
    for f in sorted(glob.glob(os.path.join(ROOT, "data", "articles", "*.json"))):
        a = json.load(open(f, encoding="utf-8"))
        a.setdefault("order", 99)
        arts.append(a)
    return sorted(arts, key=lambda a: (a["order"], a["title"]))


def words(o):
    if isinstance(o, str):
        return len(o.split())
    if isinstance(o, dict):
        return sum(words(v) for k, v in o.items() if k not in ("slug", "parts", "animation_steps", "init", "visual", "chips", "legend", "see_also", "toc", "floor_text", "floor_label", "figures"))
    if isinstance(o, list):
        return sum(words(v) for v in o)
    return 0


def reading_time(a):
    return max(1, round(words(a) / 200))


def fmt_date(d):
    return datetime.date.fromisoformat(d).strftime("%-d %b %Y")


def head(title, desc, url, image, extra=""):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{E(url)}">
<meta property="og:type" content="article">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{E(url)}">
<meta property="og:image" content="{E(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%230d0d0d'/%3E%3Ctext x='16' y='24' font-family='Arial' font-weight='900' font-style='italic' font-size='22' fill='%23E03E2D' text-anchor='middle'%3ER%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="/assets/style.css?v={VER('style.css')}">
<script defer src="https://cloud.umami.is/script.js" data-website-id="{E(SITE['umami_id'])}"></script>
{extra}
</head>
<body>"""


def nav():
    s = SITE
    return f"""<nav><div class="wrap">
 <a class="logo" href="{s['home_url']}"><span class="r">R</span><span class="n it">REV.<b>THERAPY</b></span></a>
 <button class="burger" aria-label="Menu" onclick="document.querySelector('.links').classList.toggle('open')">&#9776;</button>
 <div class="links">
  <a href="{s['cars_url']}">Car Vault</a>
  <a class="on" href="/">Garage Lab</a>
  <a href="{s['games_url']}">Games</a>
  <a href="{s['walls_url']}">Wallpapers</a>
  <a href="{s['videos_url']}">Videos</a>
  <a href="{s['blog_url']}">Blog</a>
  <a href="{s['gear_url']}">Gear</a>
 </div>
</div></nav>"""


def footer():
    return f"""<div class="wrap"><div class="sub">
 <div><h3 class="it">Join the garage</h3><p>New Garage Lab explainers and car stories, straight to your inbox.</p></div>
 <a class="btn2" href="{SITE['subscribe_url']}" data-umami-event="subscribe-open">Subscribe</a>
</div></div>
<footer><div class="wrap">
 <span>&copy; {datetime.date.today().year} Rev.Therapy &middot; Every car has a soul</span>
 <span>General explanations only. Always check your vehicle's own service information.</span>
</div></footer>"""


def figure(a):
    svg = open(os.path.join(ROOT, "partials", a["visual"] + ".svg"), encoding="utf-8").read()
    data = {"steps": a["animation_steps"], "parts": a["parts"]}
    if a.get("init"):
        data["init"] = a["init"]
        data["tau"] = a.get("tau", 0.9)
    if a.get("throttle"):
        data["throttle"] = True
        data["floor_text"] = a.get("floor_text", "")
    n = len(a["animation_steps"])
    dots = "".join(f'<button class="dot" aria-label="Step {i+1}">{i+1}</button>' for i in range(n))
    if a.get("chips"):
        chiplist = a["chips"]
    else:  # turbo flagship (original layout)
        colour = {"turbine": "c-ex", "wastegate": "c-ex", "shaft": "c-sh", "compressor": "c-in", "intercooler": "c-in", "engine": "c-en"}
        chiplist = [[p, colour[p]] for p in ["turbine", "shaft", "compressor", "wastegate", "intercooler", "engine"] if p in a["parts"]]
    chips = "".join(f'<button class="chip" data-part="{p}" aria-pressed="false"><i class="{c}"></i>{E(a["parts"][p][0])}</button>' for p, c in chiplist)
    legend = a.get("legend") or [["c-ex", "Exhaust gas"], ["c-in", "Intake / charge air"], ["c-sh", "Shaft"]]
    legend = "".join(f'<span><i class="{c}"></i>{E(t)}</span>' for c, t in legend)
    floor = f'<button class="floor" type="button">{E(a.get("floor_label", "Hold to floor it"))}</button>' if a.get("throttle") else ""
    return f"""<figure class="lab-anim" aria-label="Animated diagram">
{svg}
<script type="application/json">{json.dumps(data)}</script>
<div class="ctrl">
 <button class="play" aria-label="Pause animation"></button>
 <div class="cap" aria-live="polite"><span class="cap-num"></span><span class="cap-text"></span></div>
 {floor}
 <div class="dots" role="group" aria-label="Animation steps">{dots}</div>
</div>
<div class="legend">{legend}<span class="lg-note">Simplified schematic &middot; layouts vary</span></div>
<div class="chips"><span>Tap a part</span>{chips}</div>
<div class="part-info" hidden><b></b><p></p></div>
</figure>"""


def fig(a, key):
    f = a.get("figures", {}).get(key)
    if not f:
        return ""
    svg = open(os.path.join(ROOT, "partials", f[0] + ".svg"), encoding="utf-8").read()
    return f'<figure class="sfig">{svg}<figcaption>{E(f[1])}</figcaption></figure>'


def md(t):
    """Escape, then **bold** and [text](url)."""
    t = E(t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"\[(.+?)\]\((.+?)\)", r'<a href="\2">\1</a>', t)
    return t


def render_item(a, it):
    k, v = next(iter(it.items()))
    if k == "lead":
        return f'<p class="lede">{md(v)}</p>'
    if k == "p":
        return f"<p>{md(v)}</p>"
    if k == "h3":
        return f'<h3 class="it sub3">{E(v)}</h3>'
    if k == "callout":
        return f'<p class="note"><b>{E(v[0])}:</b> {md(v[1])}</p>'
    if k == "link":
        return f'<a class="xlink box" href="{E(v[0])}"><small>{E(v[1])}</small><span class="it">{E(v[2])}</span><em>&rarr;</em></a>'
    if k == "figure":
        a.setdefault("figures", {})["_" + v[0]] = v
        return fig(a, "_" + v[0])
    if k == "cards":
        return '<div class="comps">' + "".join(f'<div class="box comp in"><small class="ctag">{E(t)}</small><h3>{E(h)}</h3><p>{md(x)}</p></div>' for t, h, x in v) + "</div>"
    if k == "table":
        head = "".join(f'<th scope="col" class="{"th-ex" if i == 0 else "th-in"}">{E(c)}</th>' for i, c in enumerate(v["cols"]))
        rows = "".join(f'<tr><th scope="row">{E(r[0])}</th>' + "".join(f'<td data-l="{E(v["cols"][j])}">{md(x)}</td>' for j, x in enumerate(r[1:])) + "</tr>" for r in v["rows"])
        return f'<div class="tblw"><table class="tbl cmp"><thead><tr><th></th>{head}</tr></thead><tbody>{rows}</tbody></table></div>'
    if k == "proscons":
        out = ""
        for name, good, manage in v:
            g = "".join(f"<li>{md(x)}</li>" for x in good)
            m = "".join(f"<li>{md(x)}</li>" for x in manage)
            out += f'<div class="box pc"><h3 class="it">{E(name)}</h3><h4 class="plus">What it does well</h4><ul>{g}</ul><h4 class="minus">What to manage</h4><ul>{m}</ul></div>'
        return f'<div class="two pcs">{out}</div>'
    if k == "ul":
        return '<ul class="ul">' + "".join(f"<li>{md(x)}</li>" for x in v) + "</ul>"
    if k == "lists":
        out = ""
        for tag, title, items in v:
            li = "".join(f"<li>{md(x)}</li>" for x in items)
            out += f'<div class="box pc"><small class="ctag">{E(tag)}</small><h3 class="it">{E(title)}</h3><ul>{li}</ul></div>'
        return f'<div class="two pcs">{out}</div>'
    if k == "steps":
        return '<ol class="steps">' + "".join(f"<li><b>{E(t)}</b>{md(x)}</li>" for t, x in v) + "</ol>"
    if k == "myths":
        return '<div class="myths">' + "".join(f'<div class="box myth"><small>Myth {i+1:02d}</small><b>{E(t)}</b><p>{md(x)}</p></div>' for i, (t, x) in enumerate(v)) + "</div>"
    if k == "video":
        vid = video_id(v["url"])
        return (f'<div class="box avid"><button class="avid-play" type="button" data-src="{E(player(vid))}" data-title="{E(v["title"])}" aria-label="Play video: {E(v["title"])}" style="background-image:url({E(v["img"])})"></button>'
                f'<div><small>{E(v["label"])}</small><b class="it">{E(v["title"])}</b><p>{md(v["text"])}</p><a class="btn2" href="{E(v["url"])}" target="_blank" rel="noopener" data-umami-event="lab-video-tiktok">Open on TikTok</a></div></div>')
    raise ValueError("unknown block " + k)


def body_main(a, arts):
    rev = fmt_date(a["reviewed"])
    toc = ""
    if a.get("toc"):
        toc = '<nav class="toc" aria-label="In this article"><span>In this article</span>' + "".join(f'<a href="#{i}">{E(t)}</a>' for i, t in a["toc"]) + "</nav>"
    secs = ""
    for b in a["body"]:
        secs += f'<section class="sec" id="{b["id"]}"><h2 class="it">{E(b["title"])}</h2>' + "".join(render_item(a, it) for it in b["content"]) + "</section>"
    sources = ""
    if a.get("sources"):
        sources = '<div class="srcs"><h3 class="it">Sources &amp; further reading</h3><ul>' + "".join(
            f'<li><a href="{E(s[1])}" target="_blank" rel="noopener">{E(s[0])}</a></li>' for s in a["sources"]) + "</ul></div>"
    return f"""
 <div class="art">
  <div class="qa"><h2 class="it">Quick answer</h2><p>{md(a['quick_answer'])}</p></div>
  {toc}
  {secs}
  <section class="sec">
   <p class="vnote">{E(a.get('note', ''))}</p>
   {sources}
   <p class="byline">Written by {E(SITE['author'])} &middot; Reviewed {rev}. A general explanation: details vary by make, model, engine and year.</p>
  </section>
  {see_also(a)}
  <section class="sec">
   <h2 class="it">Next in the Garage Lab</h2>
   <div class="next">{next_cards(a, arts)}</div>
  </section>
 </div>"""


def see_also(a):
    """Links to matching Car Vault pages / gear reviews: "see_also": [[url, label, text], ...]"""
    if not a.get("see_also"):
        return ""
    cards = "".join(f'<a class="box" href="{E(u)}" style="padding:14px;display:block"><small>{E(l)}</small>{E(t)}</a>' for u, l, t in a["see_also"])
    return f'<section class="sec" id="see-it"><h2 class="it">{E(a.get("see_also_title", "See it on real cars"))}</h2><div class="next">{cards}</div></section>'


def next_cards(a, arts):
    others = [o for o in arts if o["slug"] != a["slug"]][:3]
    if others:
        return "".join(f'<a class="box" href="/{o["slug"]}/" style="padding:14px;display:block"><small style="color:var(--red);font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase">{E(CATS[o["category"]])}</small><br>{E(o["title"])}</a>' for o in others)
    return "".join(f'<div><small>{E(CATS[c])} &middot; Coming soon</small>{E(t)}</div>' for t, c in SITE["planned"][:3])


def legacy_main(a, arts):
    """The turbo flagship's original hand-laid sections."""
    rev = fmt_date(a["reviewed"])
    flow = "".join(f'<li class="{c}"><b>{E(n)}</b>{E(t)}</li>' for n, t, c in a["flow"])
    comps = "".join(f'<div class="box comp {c}"><h3>{E(n)}</h3><p>{E(t)}</p></div>' for n, t, c in a["components"])
    steps = "".join(f"<li><b>{E(n)}</b>{E(t)}</li>" for n, t in a["steps"])

    def concept(c):
        items = c["items"]
        if len(items) == 1 and not items[0][0]:
            body = f"<p>{E(items[0][1])}</p>"
        else:
            body = "<dl>" + "".join(f"<dt>{E(k)}</dt><dd>{E(v)}</dd>" for k, v in items) + "</dl>"
        return f'<div class="box concept"><h3 class="it">{E(c["title"])}</h3>{body}</div>'
    concepts = "".join(concept(c) for c in a["concepts"])

    cmp = a["comparison"]
    cmp_head = "".join(f'<th scope="col" class="{"th-ex" if i == 0 else "th-in"}">{E(c)}</th>' for i, c in enumerate(cmp["cols"]))
    cmp_rows = "".join(f'<tr><th scope="row">{E(r[0])}</th>' + "".join(f"<td>{E(x)}</td>" for x in r[1:]) + "</tr>" for r in cmp["rows"])
    benefits = "".join(f"<li><b>{E(n)}.</b> {E(t)}</li>" for n, t in a["benefits"])
    trade = "".join(f"<li>{E(t)}</li>" for t in a["tradeoffs"])
    sym = "".join(f'<tr><td>{E(s)}</td><td data-l="Possible causes">{E(c)}</td><td data-l="Next step">{E(n)}</td></tr>' for s, c, n in a["symptoms"])
    maint = "".join(f'<div class="box"><b>{E(n)}</b><span>{E(t)}</span></div>' for n, t in a["maintenance"])
    safety = "".join(f"<p>{E(p)}</p>" for p in a["safety"])
    sources = ""
    if a.get("sources"):
        sources = '<div class="srcs"><h3 class="it">Sources &amp; further reading</h3><ul>' + "".join(
            f'<li><a href="{E(s[1])}" target="_blank" rel="noopener">{E(s[0])}</a></li>' for s in a["sources"]) + "</ul></div>"
    nxt = "".join(f'<div><small>{E(CATS[c])} &middot; Coming soon</small>{E(t)}</div>' for t, c in SITE["planned"][:3])
    others = [o for o in arts if o["slug"] != a["slug"]][:3]
    if others:
        nxt = "".join(f'<a class="box" href="/{o["slug"]}/" style="padding:14px;display:block"><small style="color:var(--red);font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase">{E(CATS[o["category"]])}</small><br>{E(o["title"])}</a>' for o in others)

    return f"""
 <div class="art">
  <div class="qa"><h2 class="it">Quick answer</h2><p>{E(a['quick_answer'])}</p></div>

  <section class="sec" id="airflow">
   <h2 class="it">The airflow path</h2>
   <p class="lead">Follow the colours: orange is exhaust, blue is intake air.</p>
   <ol class="flow">{flow}</ol>
   <p class="vnote">{E(a['visual_note'])}</p>
  </section>

  <section class="sec" id="components">
   <h2 class="it">The main components</h2>
   <div class="comps">{comps}</div>
  </section>

  <section class="sec" id="cycle">
   <h2 class="it">The operating cycle, step by step</h2>
   <ol class="steps">{steps}</ol>
  </section>

  <section class="sec" id="concepts">
   <h2 class="it">Boost, lag and valves</h2>
   <div class="concepts">{concepts}</div>
   {fig(a, "concepts")}
  </section>

  <section class="sec" id="vs-supercharger">
   <h2 class="it">Turbocharger vs. supercharger</h2>
   {fig(a, "vs-supercharger")}
   <div class="tblw"><table class="tbl"><thead><tr><th></th>{cmp_head}</tr></thead><tbody>{cmp_rows}</tbody></table></div>
  </section>

  <section class="sec" id="pros-cons">
   <h2 class="it">Why manufacturers use them</h2>
   <div class="two">
    <div class="box plus"><h3>Benefits</h3><ul>{benefits}</ul></div>
    <div class="box minus"><h3>Trade-offs</h3><ul>{trade}</ul></div>
   </div>
  </section>

  <section class="sec" id="symptoms">
   <h2 class="it">Common symptoms</h2>
   <div class="tblw"><table class="tbl sym"><thead><tr><th>Symptom</th><th>Possible causes</th><th>Next step</th></tr></thead><tbody>{sym}</tbody></table></div>
   <p class="warn"><b>Important:</b> {E(a['symptoms_note'])}</p>
  </section>

  <section class="sec" id="maintenance">
   <h2 class="it">How to help a turbo engine last</h2>
   <div class="maint">{maint}</div>
  </section>

  <section class="sec" id="safety">
   <div class="safety">
    <h2 class="it">Safety note</h2>
    {safety}
   </div>
   {sources}
   <p class="byline">Written by {E(SITE['author'])} &middot; Reviewed {rev}. A general explanation: details vary by make, model, engine and year.</p>
  </section>

  {see_also(a)}
  <section class="sec">
   <h2 class="it">Next in the Garage Lab</h2>
   <div class="next">{nxt}</div>
  </section>
 </div>
"""


def article_page(a, arts):
    url = f"{SITE['base_url']}/{a['slug']}/"
    title = f"{a['seo_title']} | Rev.Therapy Garage Lab"
    share = f"{SITE['base_url']}/img/{a['slug']}/share.png"
    cat = CATS[a["category"]]
    rt = reading_time(a)
    rev = fmt_date(a["reviewed"])

    ld = {"@context": "https://schema.org", "@type": "TechArticle", "headline": a["title"],
          "description": a["description"], "image": share, "url": url,
          "datePublished": a["reviewed"], "dateModified": a["reviewed"],
          "author": {"@type": "Organization", "name": SITE["author"], "url": SITE["home_url"]},
          "publisher": {"@type": "Organization", "name": "Rev.Therapy", "url": SITE["home_url"]},
          "articleSection": cat, "timeRequired": f"PT{rt}M"}
    crumbs = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Garage Lab", "item": SITE["base_url"] + "/"},
        {"@type": "ListItem", "position": 2, "name": cat, "item": SITE["base_url"] + "/#" + a["category"]},
        {"@type": "ListItem", "position": 3, "name": a["title"], "item": url}]}
    extra = (f'<script type="application/ld+json">{json.dumps(ld)}</script>\n'
             f'<script type="application/ld+json">{json.dumps(crumbs)}</script>')

    main_html = body_main(a, arts) if a.get("layout") == "body" else legacy_main(a, arts)

    return head(title, a["description"], url, share, extra) + f"""
{nav()}
<header class="lhero">
 <div class="wrap">
  <div class="crumb"><a href="/">Garage Lab</a> &nbsp;&rsaquo;&nbsp; <a href="/#{a['category']}">{E(cat)}</a></div>
  <div class="kicker">{E(a['kicker'])}</div>
  <h1 class="it">{E(a['title'])}</h1>
  <p class="stand">{E(a['standfirst'])}</p>
  <div class="meta"><span class="pill"><span class="it">{E(cat)}</span></span><span>{rt} min read</span><span>Reviewed {rev}</span></div>
 </div>
</header>

<main>
 <div class="wide">
{figure(a)}
 </div>
 {main_html}
</main>
{footer()}
<script src="/assets/lab.js?v={VER('lab.js')}" defer></script>
</body>
</html>
"""


def video_id(url):
    m = re.search(r"/video/(\d+)", url)
    if not m:
        raise SystemExit(f"not a full TikTok video link: {url}")
    return m.group(1)


def player(vid):
    return f"https://www.tiktok.com/player/v1/{vid}?music_info=0&description=0&rel=0&native_context_menu=0"


def video_section():
    """Our own videos on the landing page (site.json "videos"). The TikTok player loads when it scrolls into view."""
    out = ""
    for v in SITE.get("videos", []):
        src = player(video_id(v["url"]))
        guide = f'<a class="btn2 solid" href="{E(v["article"])}" data-umami-event="lab-video-article">Read the full guide</a>' if v.get("article") else ""
        pts = "".join(f"<li><b>{E(t)}</b><span>{E(d)}</span></li>" for t, d in v["points"])
        out += f"""
 <section class="watch" id="{E(v['id'])}">
  <div class="vid"><iframe data-src="{E(src)}" title="{E(v['title'])}" allow="fullscreen; encrypted-media" allowfullscreen></iframe><button class="vid-re" type="button" title="Reload video" aria-label="Reload video">&#8635;</button></div>
  <div class="wt">
   <div class="kicker">Watch</div>
   <h2 class="it">{E(v['title'])}</h2>
   <p>{E(v['intro'])}</p>
   <ol>{pts}</ol>
   <div class="btns">{guide}<a class="btn2" href="{E(v['url'])}" target="_blank" rel="noopener" data-umami-event="lab-video-tiktok">Open on TikTok</a></div>
  </div>
 </section>"""
    return out


def index_page(arts):
    url = SITE["base_url"] + "/"
    title = "Garage Lab: How Cars Work, Explained Visually | Rev.Therapy"
    desc = "Understand your machine. Animated, plain-language explainers on how car parts work, what goes wrong and what a driver can safely check."
    filt = '<button aria-pressed="true" data-f="all">All</button>' + "".join(
        f'<button aria-pressed="false" data-f="{k}">{E(v)}</button>' for k, v in CATS.items())
    cards = "\n".join(
        f'  <a class="card" data-c="{a["category"]}" href="/{a["slug"]}/"><div class="img"><img class="fill" src="/img/{a["slug"]}/card.png" alt="{E(a["title"])} diagram" loading="lazy" width="1280" height="720"></div>'
        f'<div class="t"><div class="tg">{E(CATS[a["category"]])} &middot; {reading_time(a)} min</div><h3 class="it">{E(a["title"])}</h3><p>{E(a["card_pitch"])}</p></div></a>'
        for a in arts)
    built = {a["title"] for a in arts}
    cards += "\n" + "\n".join(
        f'  <div class="card ph" data-c="{c}"><div class="t"><div class="tg">{E(CATS[c])}</div><h3 class="it">{E(t)}</h3><div class="soon">Coming soon</div></div></div>'
        for t, c in SITE["planned"] if t not in built)
    vids = SITE.get("videos", [])
    watch = f'<a class="btn2 watch-link" href="#{E(vids[0]["id"])}" data-umami-event="lab-video-jump">&#9654; Watch: {E(vids[0]["short"])}</a>' if vids else ""
    image = f"{SITE['base_url']}/img/{arts[0]['slug']}/share.png" if arts else ""
    return head(title, desc, url, image) + f"""
{nav()}
<header class="lhero">
 <div class="wrap">
  <div class="kicker">Understand your machine</div>
  <h1 class="it">The Garage Lab</h1>
  <p class="stand">How car parts actually work, what goes wrong, and what you can safely check. Visual first, in plain language.</p>
  {watch}
 </div>
</header>
<main class="wrap">
 <div class="filters" role="group" aria-label="Filter by category">{filt}</div>
 <div class="grid">
{cards}
 </div>{video_section()}
</main>
{footer()}
<script>
var bs=document.querySelectorAll('.filters button'),cs=document.querySelectorAll('.grid .card');
function f(k){{bs.forEach(function(b){{b.setAttribute('aria-pressed',b.dataset.f===k)}});cs.forEach(function(c){{c.style.display=(k==='all'||c.dataset.c===k)?'':'none'}})}}
bs.forEach(function(b){{b.onclick=function(){{f(b.dataset.f);history.replaceState(null,'',b.dataset.f==='all'?'/':'#'+b.dataset.f)}}}});
var h=location.hash.slice(1);if(h&&document.querySelector('[data-f="'+h+'"]'))f(h);
document.querySelectorAll('.vid').forEach(function(v){{var i=v.querySelector('iframe');function go(){{if(!i.src)i.src=i.dataset.src}}
if('IntersectionObserver' in window){{var o=new IntersectionObserver(function(e){{if(e[0].isIntersecting){{go();o.disconnect()}}}},{{rootMargin:'300px'}});o.observe(v)}}else go();
v.querySelector('.vid-re').onclick=function(){{i.src='about:blank';setTimeout(function(){{i.src=i.dataset.src}},60);if(window.umami)umami.track('video-reload')}}}});
</script>
</body>
</html>
"""


def main():
    arts = load_articles()
    for a in arts:
        out = os.path.join(ROOT, a["slug"])
        os.makedirs(out, exist_ok=True)
        open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(article_page(a, arts))
    open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8").write(index_page(arts))
    today = datetime.date.today().isoformat()
    urls = [SITE["base_url"] + "/"] + [f"{SITE['base_url']}/{a['slug']}/" for a in arts]
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + \
        "".join(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod></url>\n" for u in urls) + "</urlset>\n"
    open(os.path.join(ROOT, "sitemap.xml"), "w").write(sm)
    open(os.path.join(ROOT, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nSitemap: {SITE['base_url']}/sitemap.xml\n")
    print(f"Built {len(arts)} article page(s) + index; {len(urls)} sitemap URLs")


if __name__ == "__main__":
    main()
