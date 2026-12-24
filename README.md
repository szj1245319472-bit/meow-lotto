# Meow Lotto

A retro 3D raffle show for company events. Two cat hosts present the draw on a virtual stage, with Excel roster import, live winner reveals, and results export. Rosters and draw history stay in the current browser.

## Stage preview

**[Launch the live Meow Lotto demo / 在线预览](https://meow-lotto-preview.nativeflora8.chatgpt.site)**

The hosted demo includes the bilingual Excel template examples; draw data stays in the visitor's browser.

![Meow Lotto stage with two cat hosts and the lottery machine](docs/stage-preview.png)

## Build the local-only draw stage

Requirements: Python 3 and Node.js 24. No npm install, CDN, account or API token
is used. The source archive includes `design/base/index.html`, the frozen
original Vue 3 + Three.js stage. In a full repository, the builder can also
find that baseline in Git. From this directory's repository root:

```sh
python3 design/build_retro.py
```

Deploy the five files in `dist/` together on the same origin. For a local
developer preview, `python3 -m http.server 48174 --bind 127.0.0.1 --directory dist`
and open `http://127.0.0.1:48174/`. Use the included Windows launcher if you
do not have Python. Do not open the HTML through a `file:` URL. Keep the same
origin/browser/profile to retain IndexedDB data. No draw data is kept in the
application files or transmitted to a server. XLSX input/output uses the
browser's local file and download APIs.

The precompiled Vue 3 runtime mounts the stage and both presenter panels; the
typed live presenter binds controls to the local ledger without a runtime Vue
template compiler. Three.js renders the existing stage. Rapier 0.21.0 simulates
the live-mix props (the existing visual solver is the fallback and handles
settling/chute routing). It has no access to the ledger or the draw. GSAP
3.15.1 handles live-result opacity, respecting reduced motion. Both libraries
ship locally with unchanged notices. See `dist/third-party-licenses.txt` for
Rapier and the [GSAP Standard License](https://gsap.com/standard-license/).
Embedded Chinese glyphs are covered by `dist/font-license.txt`.

For native-browser tests, use the self-contained harnesses in
`design/phase4/tests/` on a separate local origin from the event. The launcher,
site, source archive and tests should not ship real attendee spreadsheets.

## Contributors

- **ATARO**: Project direction and visual feedback.
- **GPT (Tars)**: AI collaborator for stage development, raffle features, and testing ([OpenAI Codex](https://github.com/codex)).
