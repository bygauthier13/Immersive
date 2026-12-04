# StickySound — *A feeling, in your own frequency.*

An immersive brand questionnaire built around one original track. Fifteen questions, one at a time. Each question plays over its own section of the track, which loops while the question is on screen.

- The question writes itself in on the section's first beat, as if someone were typing it in front of you.
- When you answer, the question steps back. The loop plays to its end and the next section brings the next question with it, so the track moves on rather than being cut.
- At two points the producer placed a build-up: a chapter card shows while it plays, and the next question lands on the drop.
- Hovering, touching, choosing, sliding and typing each play a quiet note in F minor, snapped to the track's grid.
- After the fifteenth answer the whole track plays from the top. It can be downloaded as an MP3, from that page only.

There is no account, no form backend and no microphone. Answers stay in memory for the session and are never sent anywhere.

## Run it

Requires Node 20+.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. Headphones are recommended.

Other scripts:

```bash
npm run build      # type-check + production build into dist/
```

```bash
npm run preview    # serve the production build
```

```bash
npm run check      # type-check only
```

The production build is static: JS, CSS, self-hosted fonts and the track files in `public/tracks/`. It makes no network requests beyond its own files.

## The track

Track 01: **F minor, 130 BPM, 3:56**, bounced from Logic Pro.

| Part | Length | Plays under |
|---|---|---|
| `q01` … `q04` | 8 bars each | questions 1–4 |
| `t-q04-q05` | 4 bars | the build-up after question 4 |
| `q05` … `q07` | 8 bars each | questions 5–7 |
| `t-q07-q08` | 4 bars | the build-up after question 7 |
| `q08` … `q15` | 8 bars each | questions 8–15 |
| `full` | 3:56 | the reveal, and the download |

### Adding or replacing a track

1. Bounce the sections into `tracks/<id>/source/` (sub-folders are fine). `tracks/01-f-minor/source/README.md` is the bounce checklist, in French, for the producer.
2. Set the tempo and key in `tracks/<id>/track.json`:
   ```json
   { "bpm": 130, "key": "F minor", "questionBars": 8, "transitionBars": 4 }
   ```
3. Run the preparation script (needs `ffmpeg` and `ffprobe`):
   ```bash
   node scripts/prepare-track.mjs tracks/01-f-minor
   ```
   - It accepts Logic-style names (`1.mp3`, `Question 1.wav`, `transition to 5.mp3`, `Full track.mp3`) as well as `q01`/`t-q04-q05`/`full`.
   - MP3s are copied untouched. WAVs are encoded to AAC.
   - It checks every file: length against the bar count, tail, loudness and peaks, and where each section sits in the full track. It warns about anything odd.
   - It writes `public/tracks/<id>/` and its `manifest.json`.
4. Point `track` in `src/brand.ts` at the folder.

## How the music moves

`src/music/player.ts` plays the sections with the Web Audio API.

**Clock.** A Worker ticks every 25 ms. Each next section is scheduled 200 ms ahead on the `AudioContext` clock, so timing doesn't drift and isn't throttled in a background tab.

**Looping.** Loops are scheduled by bar count (8 bars = 14.769 s at 130 BPM), never by file length. MP3 encoders add silence at the start of a file. All the bounces carry the same 528-sample delay, recorded in their `iTunSMPB` tag. The player compares each decoded length with the true length to know whether the browser already trimmed it.

**Answering** (`advance`):
1. The player queues the transition (if there is one) and the next section at the end of the current loop.
2. A repeat of the current loop that was already scheduled is called off if it hasn't started.
3. The interface listens for each scheduled part. It swaps the view when that part is actually heard (scheduled time plus output latency).

**Back, or sound turned on mid-way** (`jump`): the music switches at the next bar line and keeps its place in the phrase.

**No audible music** (never started, muted or paused): nothing waits. The interface moves on at once and the music, if any, follows at the next bar.

**Reveal.** The producer's own master (`full.mp3`) is fetched once when the reveal opens, with progress shown. That local copy plays through an `<audio>` element routed into the same output, and the download uses the same copy. Where the page runs in a frame that refuses direct downloads (Claude's artifact viewer), `src/ui/save.ts` hands the file to the host's save prompt instead.

The output chain is: sections + interface notes → master gain (mute) → a safety limiter (−1.5 dB ceiling, only there to catch overlaps) → speakers.

### Interface notes

`src/music/sfx.ts`. Every pitch comes from one ladder: F minor pentatonic plus the 9th (F G A♭ B♭ C E♭). No gesture can play a wrong note.

| Gesture | Sound |
|---|---|
| Pointer over an option (mouse/pen) | a soft felt note; each option has its own pitch |
| Choosing (click, tap, keys A–F) | the same note, fuller, with a bell an octave up |
| Range slider | a note each time it crosses a rung of the ladder |
| Typing | one note per character: common letters on stable tones, rare letters on colour tones; `.` and `,` on a low electric piano, `?` hangs on the 9th |
| Sending an answer | a rising fourth, C to F |

The rules:
- Notes are snapped to the 32nd-note grid of the loop and rate-limited per gesture.
- At most 8 voices play at once, with a soft dotted-eighth echo.
- Nothing plays while muted.

## The journey

1. **Invitation.**
   - A round *Begin with sound* action, with *Begin without sound* beside it.
   - Credits from the manifest: key, tempo, length.
   - No audio is created and no track file is fetched before that click.
2. **Fifteen questions.**
   - Single choice (list, scattered words, the final stack), visual choice (places, materials, hours, colours), two ranges and three open-text answers.
   - While a question types itself in, its answers are hidden and inert. Any key or tap shows it whole.
   - Screen readers get the whole sentence at once from a separate copy.
   - After answering:
     - The question fades. A line says what comes next ("Question 6 starts with the next phrase.") and fills up to the downbeat.
     - Before questions 5 and 8 a chapter card (*Part II*, *Part III*) shows while the build-up plays.
3. **Reveal.**
   - A title drawn from the answers (e.g. *Salt, Bone*, *High Noon Sheer*).
   - The full track plays from the top if the sound is on; otherwise a round Play button starts it.
   - A timeline of the 17 parts in the session's colours, *From the top*, and **Download .mp3**.
   - Below: the fifteen answers, and the privacy line.

Persistent masthead controls:
- **Sound on/off**: instant mute. The gain falls with a 12 ms time constant, starting at the click.
- **Pause/Play**.
- **Start over**: asks once, then clears everything.

## Architecture

```
scripts/prepare-track.mjs  Logic bounces → public/tracks/<id>/ + manifest.json
tracks/<id>/               track.json + the producer's source files
public/tracks/<id>/        what the site serves: sections, full.mp3, manifest.json
src/
  brand.ts             brand strings, colours and which track to play
  data/questions.ts    the fifteen questions and options
  state/store.ts       in-memory answer store (no persistence)
  music/
    player.ts          section looper, transitions, reveal playback, mute/pause
    sfx.ts             in-key interface notes
    theory.ts          key label, MIDI helpers, the F-minor ladder
    text.ts            characters → notes for typing
  visual/
    params.ts          answers → scene parameters (cloth, light, motion)
    scene.ts           full-screen WebGL fabric scene, CSS fallback, grain
  ui/
    app.ts             controller: views, waiting for the downbeat, reveal, download
    question.ts        per-type question renderers (all native inputs)
    typewriter.ts      the question writing itself in
    portrait.ts        track title and the answers read back
    dom.ts             tiny DOM helpers (text is never parsed as HTML)
  styles/              base, intro/reveal, question styles
```

## The scene

`src/visual/scene.ts` draws one length of draped fabric under one light with a small WebGL fragment shader. Answers change the cloth, its colour and the light (`src/visual/params.ts`). The music breathes through it: the analyser's low end drives the pulse, and the drift grows fuller as the track builds and peaks during the build-ups. Without WebGL a CSS gradient stands in.

Text never sits directly on the scene. Questions and the reveal's answers sit on an opaque sheet; on phones the scene is a band at the top and the sheet scrolls over it. Display type is **Fraunces**, text is **Archivo** (both SIL OFL, self-hosted).

## Privacy and accessibility

- No microphone, no analytics, no external requests. Answers live in memory and are gone when the page closes; nothing is stored locally.
- All controls are native (`button`, radio, range, `textarea`/`input`), with a visible focus outline, labelled fieldsets, `aria-pressed` on the sound toggle, `aria-valuetext` on ranges, and a polite live region that announces each question, the wait, build-ups and state changes.
- Keyboard: `A`–`F` choose an option and `Enter` continues; arrow keys move ranges; any key shows a question that is still typing.
- `prefers-reduced-motion`: questions appear whole (no typing), no entrance movement, blur or ripples.
- The whole journey works without sound. If Web Audio is unavailable the sound controls are hidden and the download still works.

## What was verified, and how

All checks ran with automated Playwright runs in headless Chromium (software GPU), against the production build with the real track:

- **Live journey, all fifteen questions, 1440×900.** Each answer was sent mid-loop. Every next question appeared within ±17 ms of its section's first beat, including both build-ups. All 17 parts were scheduled exactly on the bar grid (8, 8, 8, 8, 4, 8, 8, 8, 4, 8 … bars apart).
- **Start, typing and reveal.**
  - No audio context and no track request before Begin.
  - Answers stay inert while a question types.
  - The full track started at the reveal.
  - The download is byte-identical to `full.mp3` (9,459,136 bytes).
  - No request left the site and the console logged no errors.
- **Muted path, at 390×844 and 1280×800.**
  - Mute is scheduled 0.1 ms after the click.
  - With the sound off, the next question comes at once and the music follows to the right section, mid-phrase, on the next bar.
  - *Begin without sound* creates no audio at all; turning sound on later starts the current question's section.
  - Back keeps answers.
  - Reduced motion shows questions whole.
  - No horizontal overflow at those sizes.
- **Interface notes.** Hover and choice notes are all in F minor, land on the loop's 32nd-note grid, and stay silent when muted.

## Known limitations

- **Nobody has listened to it through this site yet.** The timing was measured on the audio clock, not by ear. The loop points, the build-ups and the interface notes against the track need a listen on headphones and phone speakers.
- **The loops restart dry.** The sections were bounced without audio tails, so reverb and delay are cut at each loop point. Measured tails sit about 24–32 dB under the music. If the restart is audible, re-bounce with *Include Audio Tail* on.
- **Exclusivity is a courtesy, not a lock.** The download only appears after question 15, but this is a static site: `full.mp3` sits at a public URL and the sections add up to the track. Real exclusivity needs a server that issues a short-lived signed link after completion. Anything that plays in a browser can also be recorded.
- **Tested on desktop Chromium only.** Not tested on Safari or Firefox, or on a physical phone. iOS sound follows the silent switch unless the browser supports `navigator.audioSession` (requested when available).
- Contrast was measured on the previous version of these layouts (lowest 6.2:1 for text at rest). The new waiting line and chapter card were not re-measured.
