# Rev.Therapy Garage Lab (lab.revtherapy.co)

Static site, same pattern as revtherapy-games / revtherapy-cars.

- `data/articles/<slug>.json`: one file per article (all the copy lives here)
- `partials/<visual>.svg`: the animated diagram for an article, inlined at build time
- `assets/style.css`, `assets/lab.js`: shared look + the diagram player
- `img/<slug>/share.png` (1200x630 social preview), `card.png` (landing-page card)
- `site.json` `videos`: our own TikToks, shown in the "Watch" section of the landing page
- article figures can loop on their own: `<svg data-pulses="cycle speed">`, see the end of `assets/lab.js`
- a `video` block in an article shows a cover image; the TikTok player loads on tap
- `python3 build.py` regenerates every page, index.html, sitemap.xml, robots.txt

Run `python3 build.py`, commit everything (including the generated HTML), push.
