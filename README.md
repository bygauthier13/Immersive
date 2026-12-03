# StickySound — *A feeling, in your own frequency.*

An immersive brand experience for a fictional fashion and culture label, staged as a campaign you walk through. A full-screen scene — one length of fabric under one light — sits behind an editorial interface. You answer fifteen questions, one at a time, and every answer writes part of a bass-house track and changes the cloth, its colour or the light. The track is composed live in the browser while you answer. At the end it plays back as a finished piece with its own title, a "composition label" showing what each answer did, and a WAV download.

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

The production build is fully static (JS, CSS and self-hosted fonts only), so `dist/` can be hosted anywhere. It makes no network requests beyond its own files.

## The journey

1. **Invitation** — a campaign poster over the scene.
   - Masthead: the wordmark, the campaign number and a short line; sound and transport controls join it once the journey starts.
   - A strong message ("Tell us what moves you. / Hear what comes back."), one paragraph, and a **round "Begin with sound"** action, with *Begin without sound* beside it.
   - No audio is created before that click. The interface fades in only once the scene's first frame is on screen.
2. **Fifteen questions**, one per screen, in four forms:
   - single choice: list, scattered words, rhythm patterns, the final stack;
   - visual choice: places, materials, hours, colours (labels always sit under the pictures);
   - two ranges;
   - three open-text answers.

   Each screen shows its number, which layer of the track it writes, and whether it's required. A live line ("The bass: A warm, saturated bass. Already broken in.") says what your answer just did. Back and Continue/Skip sit in a navigation bar that stays on screen. Progress is fifteen segments under the masthead (the current one is taller as well as coloured).
3. **Reveal** — the campaign's last page.
   - A 28-bar arrangement (lift → drop → break → lift → drop → outro, ~54 s) starts on the next bar line.
   - A title derived from your answers (e.g. *Lamplight in Leather*, *Magnetic Mix*), a round play/pause button, a section timeline, Replay and a genuine WAV download.
   - Below, on solid ground: a composition label lists every answer and what it did to the track. Each row has **Change**: you hear the loop while editing, then *Back to my track* replays the updated piece.

Persistent masthead controls: **Sound on/off** (instant mute, including notes already scheduled), **Pause/Play**, and **Start over** (asks once to confirm, then clears everything and closes the transport cleanly).

## Musical mapping

Fixed frame: **F minor, 124 BPM**, so every combination is in key and in time. `src/music/mapping.ts` is a pure function from answers to an `Arrangement`. It is recomputed from scratch on every change, so re-answering swaps a value and never stacks a layer.

During the questionnaire, a layer only sounds once its question has been answered. The loop grows from silence to a full groove as you go.

| # | Question | Writes | How |
|---|---|---|---|
| 1 | What would you wear into a room… | **Kick** | Pitch sweep, decay, click and drive per answer; *My own rules* adds a ghost kick before the bar. |
| 2 | Where does your mind go… | **Room** | Convolution reverb size/tone, ping-pong delay feedback, and a quiet ambience bed (city hum, surf, needle crackle, road wash). |
| 3 | What do you notice first? | **Top line** | Shaker, breath swells, ride, a 3-3-2 rim pattern, or a vocal chop. |
| 4 | Natural pace (range) | **Groove** | Swing amount, hat density, and whether the bassline thins out or gains a pickup. |
| 5 | Pick a material | **Bass** | Five bass synths: FM metal, saturated "leather", soft sine, square "stone", resonant "lacquer" wow. |
| 6 | First impression | **Motif** | Five two-bar hooks, all in F minor: rising, settling, insisting, open-ended, sparse. |
| 7 | A place you keep returning to (text) | **Counter-melody** | One note per word, on the word's first letter; each word's length sets the rhythm. |
| 8 | Hour | **Light** | Tone ceiling of the mix (dawn → 3 a.m.) and sub weight. |
| 9 | Colour | **Harmony** | Six chord progressions (e.g. Midnight ink holds one Fm11; Marigold leans major). Rootless voicings for chord stabs and pad. |
| 10 | Edge (range) | **Drive** | Bass saturation, clap snap (a snare body joins above the midpoint), and how bright the chord stabs open. |
| 11 | Detail | **Finish** | Restraint (fewer parts), Craft (ghost notes, fills), Surprise (a stop before the bar returns), Motion (auto-pan), Memory (longer echoes). |
| 12 | Getting dressed up (text) | **Accents** | Word lengths place hi-hat accents on a 16-step grid. The grid is drawn as you type. |
| 13 | Rhythm for the night | **Bassline** | Five patterns, shown as real step diagrams. *Let it find me* derives one from all your other answers. |
| 14 | What you'd keep (text) | **Hidden line** | A quiet, high bell phrase from your words, deep in the mix. |
| 15 | Final direction | **The drop** | Hook timbre (vox, bell, saw, felt, fifths), how open the drop filter goes, sub weight, riser length. Also the mix name. |

**Typing.** In the three text answers, each keystroke plays one quiet note on the same F-minor ladder, quantised to the next 32nd so it sits in the groove.
- The mapping is deterministic: common letters land on stable tones (F, C, A♭) and rare letters on colour tones.
- Vowels ring and consonants pluck; `.` settles on the low root and `?` hangs on the 9th.
- Limits: at most one note per 32nd slot and six voices at once.
- No note plays for Backspace/Delete, arrow keys, paste, or IME composition drafts; a committed IME word plays once.
- Nothing plays while muted.
- The line under the field shows the notes your words became.

**Mix.** Kick-keyed sidechain ducking on bass/chords/pad/hook, bus compression, a limiter and soft clip with headroom.
- The master sits around **−14 to −17 LUFS integrated with peaks ≈ −5 to −6 dBFS** across varied answer sets, measured on offline renders.
- Every level change uses ramps (no clicks).
- Pause and restart fade out and stop all scheduled sources.

## Architecture

```
src/
  brand.ts             all brand strings and colours (one place to rebrand)
  data/questions.ts    the fifteen questions, options and per-answer effect copy
  state/store.ts       in-memory answer store (no persistence)
  music/
    theory.ts          key, tempo, ladder, chords, progressions, seeded RNG
    text.ts            words → notes (typing, counter-melody, hidden line, accents)
    mapping.ts         answers → Arrangement (pure)
    voices.ts          synth voices, context-agnostic (live and offline)
    mixer.ts           buses, sidechain, reverb, delay, master chain, mute
    score.ts           what plays on each sixteenth (loop and 28-bar piece)
    engine.ts          real-time transport: Worker clock + lookahead scheduling
    render.ts          offline render of the piece + WAV encoder
  visual/
    params.ts          answers → scene parameters (cloth, light, motion)
    scene.ts           full-screen WebGL fabric scene, CSS fallback, grain
  ui/
    app.ts             controller: views, controls, reveal, download
    question.ts        per-type question renderers (all native inputs)
    portrait.ts        track title and composition label
    dom.ts             tiny DOM helpers (text is never parsed as HTML)
  styles/              base, intro/reveal, question styles
```

Scheduling uses the standard Web Audio lookahead pattern. A Worker ticks every 25 ms and schedules each sixteenth within the next 150 ms on the `AudioContext` clock, so timing doesn't drift and isn't throttled when the tab is in the background.

The download renders the same score through the same voices on an `OfflineAudioContext`, scheduled incrementally with `suspend()`. On the test machine it took ≈12 s for 58 s of audio, with live playback continuing during the render. The result is encoded as 16-bit 44.1 kHz stereo WAV. Nothing is pre-recorded and nothing is faked: if `OfflineAudioContext` is unavailable, the download button is not shown.

## The scene

`src/visual/scene.ts` draws one length of draped fabric under one light with a small WebGL fragment shader (a height field of uneven folds, lit with diffuse, specular and a satin sheen). It is a smooth shaded surface with no lines or fine pattern, so it can't cross letters or shimmer.

- **Answers** change it physically (`src/visual/params.ts`): place sets where the light sits and how the cloth falls; material sets sheen, gloss and crispness; hour and place set the light's colour and height; colour dyes the cloth; pace sets the drift; edge sharpens the pleats and the grain. Changes ease over about two seconds, and exposure is normalised so no answer brightens or darkens the screen suddenly.
- **Music**: the kick breathes through the cloth from the light outward; each answer sends one slow ripple; during the reveal the drift follows the arrangement (fuller in the drops, calmer in the break).
- **Progress**: the camera moves closer as you answer, then steps back for the reveal.
- **Pointer**: it leans the light a little. Nearing the main action (the round Begin, Continue, the round Play) calms and slows the scene, and the action answers with a ring or halo.
- **Scroll**: a slight parallax.
- It renders at half resolution (the surface is soft) and pauses when the tab is hidden. Without WebGL a CSS gradient stands in, driven by the same parameters.

### Readability rules

Text never sits directly on the scene:
- Each view has a fixed veil, cross-faded between views, that keeps the text side dark. The scene stays open elsewhere.
- Questions and the reveal's composition sit on an opaque sheet. On phones the scene is a band at the top and the sheet scrolls over it.
- Masthead controls carry their own solid background. The masthead turns solid once content scrolls beneath it.
- Grain belongs to the scene, under the veils.

Type:
- Display: **Fraunces** at a fixed, sturdy optical size and weight (titles, the question number, the final options).
- Text: **Archivo** for questions, choices, controls and everything useful.
- Buttons are sentence case. Spaced capitals are kept to a few small labels.

Contrast was measured, not estimated. The probe renders each state with text made transparent, samples the real background under every text run (scene included, over several frames) and computes the WCAG ratio. Across intro, questions (empty, answered, hover), reveal and composition, with a pale scene and a warm one, at 1440×900, 1280×720, 1024×768 and 390×844, the lowest ratio for text at rest was 6.2:1. Most text is above 9:1.

## Privacy and accessibility

- No microphone, no analytics, no external requests. Answers live in memory and are gone when the page closes; nothing is stored locally.
- The copy describes the track, never the person.
- All controls are native (`button`, radio, range, `textarea`/`input`), with:
  - a 3 px focus outline;
  - labelled fieldsets;
  - `aria-pressed` on the sound toggle;
  - `aria-valuetext` on ranges;
  - a polite live region for question changes and state.
- A chosen option is shown by shape as well as colour: a filled key box, a tick, a heavier label and a bar.
- Keyboard shortcuts:
  - `A`–`F` choose an option and `Enter` continues;
  - arrow keys move ranges;
  - in text answers, `Enter` continues and `Shift+Enter` adds a new line.
- `prefers-reduced-motion`:
  - no entrance movement, breathing ring, ripples or pointer motion;
  - the scene renders still frames only while an answer settles, then stops.
- Mobile-first with no horizontal overflow, overlapping or clipped text. This was checked by an automated sweep of every view at 13 sizes from 1440 to 320 px wide. On phones the navigation stays pinned to the bottom of the screen.
- If Web Audio is unavailable, the whole journey and the composition label still work and the sound controls are hidden. If the browser keeps audio suspended, a message explains it and sound can be retried from the masthead.

## Rebranding

Change `src/brand.ts` (name, line, campaign, invitation copy, privacy line, colours) and the questions/effect copy in `src/data/questions.ts`. The fonts are Fraunces and Archivo (both SIL OFL, self-hosted via Fontsource); swap them in `src/main.ts` and the `--display`/`--sans` tokens in `src/styles/base.css`.

## Known limitations

- The music was verified by measurement (offline renders analysed with ffmpeg: loudness, peaks, band balance, spectrograms of the arrangement) and by automated browser runs, not by listening. It needs a listen on real speakers and headphones before any public use.
- Synthesis is real-time on the main audio thread. On low-end phones a full drop could glitch. The voices were slimmed for this, but it has not been tested on physical low-end devices.
- iOS Safari: sound follows the ring/silent switch unless the browser supports `navigator.audioSession` (requested when available). It has not been tested on a physical iPhone.
- The piece is ~54 s. It is a proof of concept, not a full-length track.
- The scene was checked in headless Chromium with a software GPU (SwiftShader), at desktop and phone sizes. It has not been profiled on a physical phone. It renders at half resolution and stops when the tab is hidden, but battery and frame rate on low-end devices are unmeasured.
