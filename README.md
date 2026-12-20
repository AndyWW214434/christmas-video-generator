# 🎄 Christmas Video Maker

Create a personalized, cinematic Christmas greeting video — with music — right in your browser.

**▶ Try it: https://andyww214434.github.io/christmas-video-generator/**

## Features

- **Personal message** — recipient, message (with "Inspire me" presets), sign-off and your name
- **4 looks** — Midnight Snow, Crimson & Gold, Northern Lights (animated aurora), Sugarplum
- **Particle Christmas tree** — a rotating 3D tree of glowing particles that swirls together, with spiral light ribbons and a particle star (or switch to the classic tree with ornaments and gifts)
- **3 formats** — 16:9 (YouTube / email), 9:16 (Stories / Reels / TikTok), 1:1 (Instagram / chat)
- **Music** — Jingle Bells, We Wish You a Merry Christmas, Deck the Halls (public-domain carols, synthesized live with the Web Audio API — bells, pad, bass, sleigh bells and reverb)
- **Optional photo** — shown as a polaroid at the end
- **Download** — Full HD MP4 (WebM on browsers that can't record MP4), 12 / 15 / 20 seconds
- **Share as a link** — the recipient opens an animated card that plays with music (photos are never included in links)

The animation is a deterministic canvas scene (snowfall, a 3D particle tree or a classic tree with twinkling lights, a star that ignites, a moonlit village, a shooting star and handwritten-style title reveals), so the live preview and the exported video match frame for frame.

## Privacy

Everything runs locally in your browser. No uploads, no accounts, no tracking.

## Run locally

It's a static site with no build step:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Browser support

Video export uses `canvas.captureStream()` + `MediaRecorder`. MP4 output works in recent Chrome/Edge (126+) and Safari; Firefox records WebM. Keep the tab visible while a video renders — it records in real time.
