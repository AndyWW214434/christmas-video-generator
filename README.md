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

## ✋ Starlight Tree (gesture-controlled)

**▶ https://andyww214434.github.io/christmas-video-generator/tree/**

A glowing 3D particle tree (WebGL2, ~22,000 particles with bloom) that the recipient controls with their hands through the webcam:

| Gesture | What happens |
| --- | --- |
| ✊ Fist | Gather into the tree |
| 🖐 Open palm | Burst into a spiral galaxy |
| ✌️ Peace sign | Spell your words in particles (with fireworks) |
| 👍 Thumbs up | Open the card, with your photos and handwritten message |
| 🤟 Love-you sign | A heart with the main photo in the middle |
| ☝️ Point | Magic wand: your fingertip trails sparkles |
| 🤏 Pinch | Pull a photo off the tree |
| 👋 Move your hand | Spin the tree and part the stars like a force field |

- Up to 30 photos hang on the tree as polaroids
- No camera? Keys `1`–`5`, `Space` (photo), `B` (fireworks), `W` (mouse wand), or the toolbar
- A frozen crystal look by default: icy blue-white particles, a fine glowing spiral ribbon, a snowflake on top, falling snow and *Merry Christmas* hand-written under the tree. Theme, colours, particle count, size, ribbon turns, snow, spin, brightness and bloom are all adjustable
- Background music: **Snowlight**, an original 80s synth-pop Christmas song written for this page and synthesized live (drum machine, sleigh bells, octave synth bass, pads, FM electric piano and bells), so it's free to share. Or pick a public-domain music-box carol, or your own file
- Export a **single-file gift**: one HTML page to send. It opens with a snowflake comet that hops across the snow leaving ripples, spirals up the tree drawing its ribbon, becomes the topper, and the tree pours down from it (or pick the warp-tunnel opening instead)
- Hand tracking uses MediaPipe Gesture Recognizer, running locally in the browser; camera video never leaves the device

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
