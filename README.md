# StickySound — *A feeling, in your own frequency.*

An immersive brand experience for a fictional fashion and culture label. You answer fifteen editorial questions, one at a time, and every answer writes part of a bass-house track. The track is composed live in the browser while you answer. At the end it plays back as a finished piece with its own title, a "composition label" showing what each answer did, and a WAV download.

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

The production build is fully static (≈29 kB gzipped JS + 9 kB CSS + self-hosted fonts), so `dist/` can be hosted anywhere. It makes no network requests beyond its own files.

## The journey

1. **Invitation** — "Tell us what moves you. Hear what comes back."
   - Two explicit starts: *Begin with sound* or *Begin without sound*.
   - No audio is created before that click.
   - A headphone/volume note sits beside the buttons without blocking them.
2. **Fifteen questions**, one per screen, in four forms:
   - single choice: list, scattered words, rhythm patterns, the final stack;
   - visual choice: places, materials, hours, colours;
   - two ranges;
   - three open-text answers.

   Each screen shows which layer of the track it writes. A live line ("The bass — A warm, saturated bass. Already broken in.") says what your answer just did. Required and optional questions are labelled. Back, Continue and Skip are always available. Progress is a quiet hairline under the masthead.
3. **Reveal**
   - A 28-bar arrangement (lift → drop → break → lift → drop → outro, ~54 s) starts on the next bar line.
   - A title derived from your answers (e.g. *Lamplight in Leather (Magnetic Mix)*), a play/pause/replay player with a section timeline, and a genuine WAV download.
   - A composition label lists every answer and what it did to the track. Each row has **Change**: you hear the loop while editing, then *Back to my track* replays the updated piece.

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
    params.ts          answers → visual parameters
    field.ts           canvas "thread curtain" driven by the analyser + grain
  ui/
    app.ts             controller: views, controls, reveal, download
    question.ts        per-type question renderers (all native inputs)
    portrait.ts        track title and composition label
    dom.ts             tiny DOM helpers (text is never parsed as HTML)
  styles/              base, intro/reveal, question styles
```

Scheduling uses the standard Web Audio lookahead pattern. A Worker ticks every 25 ms and schedules each sixteenth within the next 150 ms on the `AudioContext` clock, so timing doesn't drift and isn't throttled when the tab is in the background.

The download renders the same score through the same voices on an `OfflineAudioContext`, scheduled incrementally with `suspend()`. On the test machine it took ≈12 s for 58 s of audio, with live playback continuing during the render. The result is encoded as 16-bit 44.1 kHz stereo WAV. Nothing is pre-recorded and nothing is faked: if `OfflineAudioContext` is unavailable, the download button is not shown.

The thread curtain is the composition made visible:
- the kick pushes threads away from the light;
- hats brighten them;
- each answer moves the light, colour, drape and texture, and sends one ripple.

## Privacy and accessibility

- No microphone, no analytics, no external requests. Answers live in memory and are gone when the page closes; nothing is stored locally.
- The copy describes the track, never the person.
- All controls are native (`button`, radio, range, `textarea`/`input`), with visible focus, labelled fieldsets, `aria-pressed` on the sound toggle, `aria-valuetext` on ranges, and a polite live region for question changes and state.
- Keyboard shortcuts:
  - `A`–`F` choose an option and `Enter` continues;
  - arrow keys move ranges;
  - in text answers, `Enter` continues and `Shift+Enter` adds a new line.
- `prefers-reduced-motion`: no entrance motion or grain animation, and the field renders still frames that change only when an answer changes.
- Mobile-first with no horizontal overflow (checked at 390 px wide). On narrow screens the navigation is pinned to the bottom of the screen.
- If Web Audio is unavailable, the whole journey and the composition label still work and the sound controls are hidden. If the browser keeps audio suspended, a message explains it and sound can be retried from the masthead.

## Rebranding

Change `src/brand.ts` (name, line, campaign, invitation copy, privacy line, colours) and the questions/effect copy in `src/data/questions.ts`. The fonts are Bodoni Moda and Archivo (both SIL OFL, self-hosted via Fontsource); swap them in `src/main.ts` and the `--serif`/`--sans` tokens in `src/styles/base.css`.

## Known limitations

- The music was verified by measurement (offline renders analysed with ffmpeg: loudness, peaks, band balance, spectrograms of the arrangement) and by automated browser runs, not by listening. It needs a listen on real speakers and headphones before any public use.
- Synthesis is real-time on the main audio thread. On low-end phones a full drop could glitch. The voices were slimmed for this, but it has not been tested on physical low-end devices.
- iOS Safari: sound follows the ring/silent switch unless the browser supports `navigator.audioSession` (requested when available). It has not been tested on a physical iPhone.
- The piece is ~54 s. It is a proof of concept, not a full-length track.
