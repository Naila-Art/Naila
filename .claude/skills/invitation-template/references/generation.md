# Generating Frames & Video in Google Flow

Google Flow (`https://flow.google.com/`) generates both stills and the 6s opening video:

| Asset | Flow setting | Cost |
|---|---|---|
| Start + end frames | Mode **Image** (Nano Banana), `9:16`, `x1` | `0` credits |
| Opening video | Mode **Video → Frames** (start + end), `9:16`, `x1`, `6 s`, `720p` | `18` credits |

## Anti-bot rules (strict)

- **Drive by hand only** (human or browser-tool clicks). Scripted drivers (Playwright, Ego generation scripts, CLI wrappers) tripped Flow's *"We noticed some unusual activity"* block after ~15 images.
- **Max 2 parallel browser-tool workers**, one tab and one design each (~4–5 min/design). Running 3 in parallel tripped the check after ~45 generations.
- **Hard stop**: on any *Failed*, *unusual activity*, policy error, captcha, or verification → stop all workers immediately, screenshot, report, and wait. Never retry in the same project or evade checks; regenerate in a new project after waiting.

## Flow UI quirks (worker checklist)

1. Pass `tabId` on **every** browser call (including typing and keys) so parallel workers never corrupt each other's tabs.
2. Rename the new project by **triple-clicking** the default date title (`Cmd+A` is unreliable), typing `<DESIGN>`, pressing Enter, and confirming no date text remains.
3. Switch **Flow Agent** (spark icon) **OFF** before generating.
4. Confirm settings modal is **closed** and prompt box is focused with visible text before clicking Generate.
5. In Video mode, explicitly switch from **Ingredients** (default) to **Frames**. Set the Length slider by clicking the thumb and pressing arrow keys (`1s` per press).
6. The frame picker lists the **newest image first** (the end frame) — verify Start and End slots visually via zoom-screenshot, never by position.
7. Verify displayed cost is **18 credits** (hard stop if `> 20`), then submit **once**. Wait 2–6 min until the play icon appears.

## Downloading & verifying

The built-in browser cannot save files. Download via Ego Lite (`ego-browser` skill, signed into the same Google account) using `gflow-test/batch/ego-download.mjs` (download-only, never generates):

```bash
# /tmp/ego-dl.json = {"authuser": <slot>, "outRoot": ".../out", "items": [{"id": "design-007", "url": "<project-url>"}]}
ego-browser nodejs < gflow-test/batch/ego-download.mjs
python3 scripts/template-assets.py --verify gflow-test/batch/out/<design>/video.mp4
```

Then visually compare first vs last frame: closed → open, identical camera axis, zero text/hands, calm area for names.
