# Tab Library

Guitar, bass and ukulele tabs you can hear, slow down, loop, transpose and edit. It is a plain website with no build step, accounts or database, so GitHub Pages can host it for free.

## Put it online

1. In this repo, open **Settings**, then **Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
3. After a minute or two the site is at `https://YOUR-NAME.github.io/REPO-NAME/`.

The site is public: anyone with the link can open it. Only people who can change this repo can add tabs to the library.

## Add a tab

1. Make a tab with **Write a tab** on the site and choose **Download for the library**, or use a Guitar Pro (`.gp`, `.gp3` to `.gp5`, `.gpx`) or MusicXML file.
2. Upload the file to the `tabs` folder.
3. Add a line for it in `tabs/index.json`, with a comma after every line except the last:

```json
{"file":"my-tab.alphatex","title":"My tab","note":"Short description","instrument":"guitar","level":"Easy","kind":"Song"}
```

`instrument` is `guitar`, `bass` or `ukulele`. `kind` is `Song` or `Exercise`.

Only add music you wrote, music in the public domain, or music you have a license to publish.

## Run it on your computer

Browsers block parts of the site when you open `index.html` directly, so start a small server in this folder and visit http://localhost:8000:

```
python3 -m http.server 8000
```

## What is inside

| Path | What it does |
| --- | --- |
| `tabs/` | The tabs, and `index.json`, which lists them |
| `js/library.js` | Catalogue, search and filters |
| `js/player.js` | Sheet, playback, looping, auto-scroll, transpose controls |
| `js/editor.js` | Tab editor and share links |
| `js/music.js` | Tunings, chord shapes and transposing |
| `tools/make-starter-tabs.mjs` | Regenerates the starter tabs (this overwrites `tabs/index.json`) |
| `vendor/` | alphaTab 1.9.0 (MPL-2.0), Bravura font (OFL), SONiVOX sounds (Apache 2.0), Familjen Grotesk font (OFL) |
