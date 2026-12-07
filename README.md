# Immersive — fifteen questions over one original track

An immersive brand questionnaire built around one original track. Fifteen questions, one at a time. Each question plays over its own section of the track, which loops while the question is on screen.

It comes in three editions that share everything but the words (see [Editions](#editions)):

| Edition | What it asks | Run it |
|---|---|---|
| **IMMERSIVE** (V2, the default) | *Démo Elsewhere · Été 2027.* In French, for prospects in France: fifteen questions a fashion brand (the demo brand *Elsewhere*) would ask before designing its summer 2027 collection. | `npm run dev` |
| **StickySound** (V1, unchanged) | *A feeling, in your own frequency.* Fifteen questions about feeling and style. | `npm run dev:v1` |
| **IMMERSIVE · BASS 130** (fragrance launch concept 2027) | *Help us build BASS 130, the fragrance that doesn't exist yet.* In English: fifteen questions a fashion or sport house would ask before launching a fragrance; the track's three parts are the scent's top, heart and base notes. A neutral demo, plus pitch builds for three houses. | `npm run dev:bass` |

- The question writes itself in on the section's first beat, as if someone were typing it in front of you.
- When you answer, the question steps back. The loop plays to its end and the next section brings the next question with it, so the track moves on rather than being cut.
- At two points the producer placed a build-up: a chapter card shows while it plays (in IMMERSIVE, the orb carries a short *Interlude musical* text instead), and the next question lands on the drop.
- Hovering, touching, choosing, sliding and typing each play a quiet note in F minor, snapped to the track's grid.
- The picture plays with the music. The fabric pulses on every kick, a ring leaves the light on the beat, the folds swell with the bass, and the sheen catches the hi-hats. While you wait for the next part, a spectrum stands on the progress line and fills up to the downbeat.
- After the fifteenth answer the whole track plays from the top. It can be downloaded as an MP3, from that page only.
- The reveal says how the track can be used: listen as much as you like, every day; post it on social media as long as you tag the brand (**@elsewhere** / **@StickySound**); anything else isn't included.

There is no account, no form backend and no microphone. Answers stay in memory for the session and are never sent anywhere.

## Run it

Requires Node 20+.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. Headphones are recommended. That is IMMERSIVE; for StickySound:

```bash
npm run dev:v1
```

Other scripts:

```bash
npm run build      # type-check + production build of IMMERSIVE into dist/
```

```bash
npm run build:v1   # the same for StickySound
```

```bash
npm run build:bass   # BASS 130, neutral demo (no house named)
```

```bash
npm run build:bass:puma   # BASS 130 pitch build for PUMA (also :champion, :offwhite)
```

```bash
npm run preview    # serve the production build
```

```bash
npm run check      # type-check only
```

The production build is static: JS, CSS, self-hosted fonts and the track files in `public/tracks/`. It makes no network requests beyond its own files.

## Editions

An edition is everything that changes between versions: the brand and its copy, the fifteen questions, how the track is named from the answers, and how the answers dress the scene. Everything else (the music engine, the scene, the interface, the reveal) is shared.

- `src/editions/immersive.ts` and `src/editions/stickysound.ts` each export one `Edition` (`src/editions/types.ts`); `src/editions/bass130.ts` exports `bass130(house)`, which makes one for a given house.
- `src/edition.ts` picks one from Vite's mode: the default modes build IMMERSIVE, `--mode stickysound` builds StickySound, `--mode bass` (or `bass-puma`, `bass-champion`, `bass-offwhite`) builds BASS 130. The choice is fixed at build time, so each bundle holds only its own edition. (The French helper `fr()` is marked `@__NO_SIDE_EFFECTS__` so its calls are dropped from the other bundles.)
- `vite.config.ts` fills the page title, description and masthead in `index.html` from the same edition.
- `src/brand.ts` and `src/data/questions.ts` re-export the chosen edition's brand and questions, so the rest of the code doesn't know there are two.
- Every interface string (buttons, hints, toasts, screen-reader announcements, the reveal) is in the edition's `copy`, from `src/editions/copy.ts`: `EN` for StickySound, `FR` for IMMERSIVE. `vite.config.ts` also sets `<html lang>` and the no-script line from it.
- One behaviour is per edition: with `orb: true` (IMMERSIVE), a large visualizer takes the middle of the screen while the music plays out to the next question, and replaces the chapter card in the build-ups. With `interludes`, the orb shows the edition's own title and text in each build-up. StickySound keeps the plain waiting line and the card.
- An option can borrow art made for another id (`art: 'coast'`), and a colour option can be several bands (`swatches: [...]`, shown as *3 tons*). That is how IMMERSIVE's places, fabrics, hours and palettes reuse the existing pictures.

StickySound was moved into its edition file as it was. Compared against the commit before the split, its questions and brand text are identical, and across 2,000 random sets of answers its track names, scene settings and read-back answers are identical too. When the interface strings moved into `copy`, every string StickySound shows or announces was captured on 40 screens before and after: identical (the one addition is an invisible, `aria-hidden` copy of the slider word that measures it).

### IMMERSIVE: the fifteen questions (in French)

The questions, the body text, the two interlude texts and the reveal's title and subtitle are the client's. Same question types as StickySound, in the same order, so the same art carries them: two new places (*day*, *office*) and a fifth one, *partout*; six fabric swatches; two new skies (*voyage*, *du matin au soir*); and palettes drawn as three bands.

| # | Part | Question | Type | What a brand learns |
|---|---|---|---|---|
| 1 | I | Pour l’été prochain, quelle pièce aimeriez-vous *trouver plus facilement ?* | list | the piece people can't find: dress, shirt, trousers, layer, set, accessory |
| 2 | I | Où porteriez-vous *le plus cette pièce ?* | places | city, work, holidays, evening, everywhere |
| 3 | I | Dans une tenue d’été, *quelle pièce donne le ton ?* | words | the statement piece |
| 4 | I | Pour une pièce d’été, *qu’est-ce qui compte le plus ?* | slider | lightness … allure |
| 5 | II | Quelle matière *vous attire pour l’été ?* | swatches | linen, light cotton, poplin, pointelle, satin, technical |
| 6 | II | Qu’est-ce qui vous fait le plus *renoncer à une pièce d’été ?* | list | the reason not to buy: heat, cut, creasing, styling, one occasion, price |
| 7 | II | Quelle pièce avez-vous *le plus portée l’été dernier,* et pourquoi ? | text | what earns loyalty, in their words |
| 8 | III | À quel moment avez-vous le plus besoin *d’une tenue qui fonctionne ?* | hours | morning, workday, lunch, travel, evening, all day |
| 9 | III | Quelle palette *vous ressemble* pour l’Été 2027 ? | colours | ecru, earth, pastel, blue, bright, neutral with one accent |
| 10 | III | Quelle place *la couleur* devrait-elle prendre dans la collection ? | slider | easy tones … colours that catch the eye |
| 11 | III | Qu’est-ce qui vous ferait choisir *une pièce d’été Elsewhere ?* | list | the deciding reason: cut, feel, versatility, detail, provenance, value |
| 12 | III | Quelle pièce aimeriez-vous *qu’Elsewhere imagine* pour l’été prochain ? | text | the gap, in their words |
| 13 | III | Quel budget vous semblerait juste pour une pièce *que vous porterez tout l’été ?* | list | price band, under 75 € … over 400 € |
| 14 | III | Imaginez *votre tenue idéale* pour une longue journée d’été. Quelles pièces la composent ? | text | the outfit, in their words |
| 15 | III | Si Elsewhere devait retenir une seule direction pour l’Été 2027, *laquelle choisiriez-vous ?* | stack | essentials, easy elegance, natural fabrics, bolder colour, the unexpected |

The *Interlude musical* texts play in the two build-ups the track has, after questions 4 and 7 (the client's draft placed them after 7 and 11; moving them means the producer re-bouncing the transitions at those points).

The track is named after the summer described, from the piece, fabric, palette, moment and place: *Chemise en popeline*, *Soir d’été en satin*, *Sel, sable*, *Midi, pastel*. The catalogue code starts `IM–`, and the download is `IMMERSIVE - <name>.mp3`.

French typography: a narrow no-break space before `? ! ; :`, a no-break space before `€` and `%`, « » around quoted answers, and a word joiner after hyphens in the questions so *qu’est-ce* or *aimeriez-vous* never splits across lines.

Like StickySound, IMMERSIVE sends nothing anywhere: the answers stay on the page. For a brand to actually read them, the site would need a backend to receive them and the privacy wording would have to change with it.

### BASS 130: a fragrance launch, in fifteen questions (English)

The concept is still IMMERSIVE (masthead: *IMMERSIVE — Fragrance launch concept · 2027*). *BASS 130* is the fragrance, which doesn't exist yet: the name is the track's tempo. The intro says only *The fragrance that doesn't exist yet. Help us build BASS 130.* and one line on the fifteen questions and the track. The track's three parts are the three layers of a scent: the build-ups announce *Heart notes* and *Base notes* in the orb.

| # | Notes | Question | Type | What the house learns |
|---|---|---|---|---|
| 1 | top | What is a fragrance *to you?* | list | the segment; *Not my thing, yet* is who to convert |
| 2 | top | Where would it *spend most of its time?* | places | street, court or gym, work or studio, night, on the move |
| 3 | top | Pick the word *it should leave behind.* | words | clean, bold, warm, raw, smooth |
| 4 | top | Up close or across the room: *how loud should it be?* | slider | projection |
| 5 | heart | Which texture should it *feel like on skin?* | swatches | the scent family without jargon: cotton, fleece, leather, metal, mesh, silk |
| 6 | heart | What makes you *stop wearing* a fragrance? | list | the pain points: longevity, strength, sameness, price, style, ritual |
| 7 | heart | Which scent takes you *straight back somewhere,* and where? | text | memories, in their words |
| 8 | base | When do you *reach for the bottle?* | hours | moments of use, and so formats |
| 9 | base | Which colours *smell like you?* | colours | citrus, green, aquatic, amber, smoky, soft musk, as palettes |
| 10 | base | Familiar or unexpected: *how new should it smell?* | slider | appetite for novelty |
| 11 | base | What would make you buy *BASS 130?* | list | purchase drivers |
| 12 | base | Name the song *it should sound like.* | text | the audience's music, for the campaign |
| 13 | base | What would you pay for *a bottle you'd wear every day?* | list | price band, under $40 … over $150 |
| 14 | base | Describe the moment you'd want *someone to notice it on you.* | text | campaign scenes, in their words |
| 15 | base | Give BASS 130 *one direction.* | stack | street, stadium, studio, after dark, off-grid |

The track is named from the palette, hour, place and texture: *Amber, After Dark*, *Citrus Street*, *Leather & Ice Blue*, *Studio, Post-Game*. The download is `IMMERSIVE - <name>.mp3`, the catalogue code starts `BS–`.

**Houses.** `src/editions/bass130.ts` holds the words that change per house (an opening sentence for the intro, and the handle to tag): `HOUSE_NEUTRAL` (no house named, the demo to show anyone) and the pitch versions `HOUSE_PUMA`, `HOUSE_CHAMPION`, `HOUSE_OFFWHITE`. Each is its own Vite mode (`bass`, `bass-puma`, `bass-champion`, `bass-offwhite`), and a bundle holds only its own house's words, so a build sent to one house never names another. New art for this edition: a basketball court (Q2) and fleece and mesh swatches (Q5).

**Interface sounds.** BASS 130 replaces the synth notes on hover, choice, slider and typing with four one-shot samples (`src/assets/sfx/`, listed in `src/editions/bass130-sfx.ts`): a synth pluck bleep (C5), tape keys (E4), a sine pluck (C4) and an electric piano (E4, a quarter-tone sharp, measured, as its file name gives no note). Each was trimmed, faded and matched offline to the same loudness (−22.7 LUFS momentary peak). In the page they take turns at random, never the same one twice running, all at one level (no velocity), each retuned to the note the gesture asks for: same note name, nearest octave to the recording, so none is stretched by more than half an octave. Until they load, or if they fail, the synth plays. Only BASS 130 builds carry the files (`vite.config.ts` gives the other editions an empty list).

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
4. Point `track` in the edition's brand (`src/editions/*.ts`) at the folder.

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

## How the picture follows the music

`src/music/analysis.ts` listens to what is actually playing, after the mute, through two taps that don't reach the speakers: the full output, and a copy low-passed at 110 Hz.

**Kicks land on the beat.** In this bounce a kick's click is on the grid but its low end peaks about 40 ms later, and the listener hears the output later than the analyser sees it. So a pulse fired on detection would trail the sound. The kick detector (a sharp rise of the low end, 200 ms apart at most) only decides whether this stretch of the track has a kick on the beat. While it does, the pulse fires on the track's own beat grid at the moment that beat is heard (scheduled time plus the reported output latency, minus a frame); the first beat of each bar hits a little harder. When the kick drops out, the pulses fade within two beats. When it comes back, the first one fires as soon as it is detected.

**Without a kick** (question 1's section is a 16th-note pluck pattern), the plucks lead: softer pulses on the beats they land on, and a small push from the others.

**Bands.** Bass, mids and highs are each read against their own last few seconds, so what pumps with the kick swings fully each beat and a steady pad reads low. Loudness (RMS) moves slowly.

**Spectrum.** 48 log-spaced bands from 35 Hz to 14 kHz, tilted +4.5 dB per octave so the top end reads beside the bass. Each band moves within its own recent range and is weighted by how loud it is against the loudest band, so a mastered low end doesn't sit pinned at the top.

What uses it:

| Where | What moves |
|---|---|
| The scene (`src/visual/scene.ts`) | kick: a bulge under the light and a brighter light; beat: a ring leaving the light; bass: fold depth and drift speed; highs: sheen and specular; loudness: exposure. Build-ups lean in closer as they rise. |
| Waiting for the next part | a spectrum standing on the progress line, lit up to the playhead (`src/ui/visualizer.ts`) |
| The orb (IMMERSIVE only) | in the middle of the space the question leaves: a contour drawn from the spectrum, mirrored three times around a circle, that swells on the kick; echoes of it travel out to the rim every 50 ms; each kick sends a ring out; the rim fills up to the next question. In a build-up it names the part (*Part II*), or shows the edition's interlude (*Interlude musical*, I or II, with its text), and spins faster (`src/ui/orb.ts`). |
| Build-up card (StickySound) | the same spectrum as the waiting line, in the signal colour |
| Reveal | the same, above the 17-part timeline, lit up to the playhead |
| Masthead | the sound button becomes a four-bar meter; the current progress segment swells on each kick |

With the sound off or paused everything settles (with the sound off there is no wait, so no orb); with reduced motion the visualizers are hidden (the plain lines stay), the orb is a still circle with its progress rim, and the scene doesn't pulse.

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
     - The question fades and the scene opens up. A line says what comes next ("Question 6 starts with the next phrase.") and a spectrum on top of it fills up to the downbeat.
     - Before questions 5 and 8 a chapter card (*Part II*, *Part III*) shows while the build-up plays, with its own spectrum.
3. **Reveal.**
   - A title drawn from the answers (e.g. *Salt, Bone*, *High Noon Sheer*).
   - The full track plays from the top if the sound is on; otherwise a round Play button starts it.
   - A spectrum and a timeline of the 17 parts in the session's colours, *From the top*, and **Download .mp3**.
   - Under the player: "Yours to play every day. On social media, tag @StickySound."
   - **How you can use it**: *Listen* (every day, it's yours to keep), *Post* (on social media, as long as you tag @StickySound), *Not included* (streaming services, ads, resale). The wording and the handle live in `src/brand.ts` (`handle`, `usage`).
   - Below: the fifteen answers, and the privacy line.

Persistent masthead controls:
- **Sound on/off**: instant mute. The gain falls with a 12 ms time constant, starting at the click.
- **Pause/Play**.
- **Start over**: asks once, then clears everything.

## Architecture

```
vite.config.ts             fills index.html's title and masthead from the edition
scripts/prepare-track.mjs  Logic bounces → public/tracks/<id>/ + manifest.json
tracks/<id>/               track.json + the producer's source files
public/tracks/<id>/        what the site serves: sections, full.mp3, manifest.json
src/
  edition.ts           which edition this build is (from Vite's mode)
  editions/
    types.ts           what an edition provides
    copy.ts            every interface string, in English (EN) and French (FR)
    immersive.ts       V2, in French: Elsewhere demo brand, questions, interludes, track naming, scene mapping
    bass130.ts         IMMERSIVE for the BASS 130 fragrance, in English: one set of questions, a house per build
    stickysound.ts     V1: the same, as it shipped
  brand.ts             the edition's brand strings, colours and track
  data/questions.ts    question types; the edition's fifteen questions
  state/store.ts       in-memory answer store (no persistence)
  music/
    player.ts          section looper, transitions, reveal playback, mute/pause, beat grid
    analysis.ts        kick, bands, loudness, spectrum; pulses locked to the beat grid
    sfx.ts             in-key interface notes
    theory.ts          key label, MIDI helpers, the F-minor ladder
    text.ts            characters → notes for typing
  visual/
    params.ts          what the scene can look like; shared light and material tables
    scene.ts           full-screen WebGL fabric scene, CSS fallback, grain
  ui/
    app.ts             controller: views, waiting for the downbeat, reveal, download
    visualizer.ts      spectrum bars standing on a progress line
    orb.ts             the large waiting visualizer (editions with `orb`)
    save.ts            download, or the host's save prompt inside Claude's artifact viewer
    question.ts        per-type question renderers (all native inputs)
    typewriter.ts      the question writing itself in
    portrait.ts        track title and the answers read back
    dom.ts             tiny DOM helpers (text is never parsed as HTML)
  styles/              base, intro/reveal, question styles
```

## The scene

`src/visual/scene.ts` draws one length of draped fabric under one light with a small WebGL fragment shader. Answers change the cloth, its colour and the light (`src/visual/params.ts`). The music plays through it (see *How the picture follows the music*), and the drift grows fuller as the track builds and peaks during the build-ups. While you wait for the next part the light moves out from behind the text. Without WebGL a CSS gradient stands in.

Text never sits directly on the scene. Questions and the reveal's answers sit on an opaque sheet; on phones the scene is a band at the top and the sheet scrolls over it. Display type is **Fraunces**, text is **Archivo** (both SIL OFL, self-hosted).

## Privacy and accessibility

- No microphone, no analytics, no external requests. Answers live in memory and are gone when the page closes; nothing is stored locally.
- All controls are native (`button`, radio, range, `textarea`/`input`), with a visible focus outline, labelled fieldsets, `aria-pressed` on the sound toggle, `aria-valuetext` on ranges, and a polite live region that announces each question, the wait, build-ups and state changes.
- Keyboard: `A`–`F` choose an option and `Enter` continues; arrow keys move ranges; any key shows a question that is still typing.
- `prefers-reduced-motion`: questions appear whole (no typing), no entrance movement, blur, ripples, beat pulses or visualizers.
- The whole journey works without sound. If Web Audio is unavailable the sound controls are hidden and the download still works.

## What was verified, and how

All checks ran with automated Playwright runs in headless Chromium (software GPU), against the production build with the real track:

- **Live journey, all fifteen questions, 1440×900.** Each answer was sent mid-loop. Rerun after the music-reactive visuals were added: every next question appeared between 3 ms before and 59 ms after its section was scheduled to start (13 of 14 within 37 ms), including both build-ups. The sound itself is heard ~30 ms after the scheduled time (the reported output latency), and the headless browser draws ~36 frames a second, so a view can only be seen to arrive to within about one frame. The run before those visuals measured ±17 ms. All 17 parts were scheduled exactly on the bar grid (8, 8, 8, 8, 4, 8, 8, 8, 4, 8 … bars apart).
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
- **Editions.**
  - Each bundle holds only its own edition's text (checked by searching the built JS).
  - StickySound is unchanged (see [Editions](#editions)).
  - IMMERSIVE (French) walked through end to end at 1440×900 and 390×844: every question renders, no horizontal overflow, no console errors; the reveal names the track (e.g. *Sel, sable*) and the download is `IMMERSIVE - Sel, sable.mp3`. With the sound on, the orb shows *Suivante 02* on a wait and both interludes with their text, and the announcements are in French.
  - BASS 130 walked through at 1440×900 and 390×844: every question renders, no horizontal overflow, no console errors; the orb says *Heart notes* and *Base notes* in the build-ups; the download is `IMMERSIVE - <name>.mp3`, byte-identical to the master. The mute, reveal and muted checks pass on it (the cut is scheduled 0.1 ms after the click, measured in the page). Each of the four BASS 130 builds contains only its own house's name, and no edition's bundle contains another edition's text.
  - Long French text checked on screen: the round *Commencer* button, the five places and six fabrics on one row, the slider word scaled to its line (*Des couleurs qui attirent le regard*), the last question's five phrases fitting above the buttons.
  - The muted, silent, reduced-motion, instant-mute and reveal (autoplay, pause, single fetch) checks pass on IMMERSIVE. With the sound off, both editions show the next question 0.69–0.71 s after the click, measured in the page.
- **Interface notes.** Hover and choice notes are all in F minor, land on the loop's 32nd-note grid, and stay silent when muted.
- **Picture against the music.** Recorded frame by frame on sections 1, 2, 5, 12 and the full track at the reveal:
  - Every pulse fired within 0–0.07 of a beat (0–32 ms; the headless browser draws ~36 frames a second) after the beat was due to be heard, one per beat: 11 in 5 s at 130 BPM.
  - Section 1, which has no kick, gets the softer pluck pulses on the beat and no false kicks.
  - In the files themselves, the kick's click sits on the grid and its low end peaks ~40 ms later (measured with ffmpeg), which is why pulses follow the grid rather than detection.
  - Spectrum bars move across the whole width (per-band standard deviation 0.15–0.27 on loud sections) instead of sitting pinned.
  - Screenshots at 1440×900 and 390×844 of the waiting spectrum, the build-up card, the reveal and the usage terms; no horizontal overflow, no console errors.
- **The orb (IMMERSIVE).** Screenshots at 1440×900 and 390×844 while waiting, through the first build-up and after question 15 (*Your track*), and with reduced motion (still). It shows on every wait with the sound on, takes over from the chapter card, and is gone when the next question or the reveal lands. Drawing it costs 0.4 ms a frame (median; 0.7 ms at the 95th percentile) in headless Chromium's software canvas. StickySound checked in the browser: no orb, waiting line and chapter card as before.

## Known limitations

- **Nobody has listened to it through this site yet.** The timing was measured on the audio clock, not by ear. The loop points, the build-ups and the interface notes against the track need a listen on headphones and phone speakers.
- **The loops restart dry.** The sections were bounced without audio tails, so reverb and delay are cut at each loop point. Measured tails sit about 24–32 dB under the music. If the restart is audible, re-bounce with *Include Audio Tail* on.
- **Exclusivity is a courtesy, not a lock.** The download only appears after question 15, but this is a static site: `full.mp3` sits at a public URL and the sections add up to the track. Real exclusivity needs a server that issues a short-lived signed link after completion. Anything that plays in a browser can also be recorded.
- **Tested on desktop Chromium only.** Not tested on Safari or Firefox, or on a physical phone. iOS sound follows the silent switch unless the browser supports `navigator.audioSession` (requested when available).
- **IMMERSIVE's brand and handle are placeholders.** *Elsewhere* is used as a demo name and the reveal asks people to tag `@elsewhere`; for a real client, set the brand, `handle` and usage terms in `src/editions/immersive.ts`, and check that the name and handle aren't someone else's.
- **BASS 130's pitch builds name real companies.** They are concepts to show those companies (the intro opens with a line naming the house), not pages to publish. The handles (`@puma`, `@champion`, `@off____white`) are unchecked: confirm them before sending. Prices are in US dollars. *BASS 130* was checked against fragrances sold online, not against trademark registers.
- **Some French text was written here, not by the client:** the intro headline and kicker, the page description, the privacy line, the hints, the middle words of the two sliders, which words of each question are in italics, the usage terms, the reveal's closing line, the track-name vocabulary and all interface copy (`FR` in `src/editions/copy.ts`). Worth a read by a native speaker before it goes to a client.
- **The usage terms are plain words, not a licence.** They say what a listener may do (listen, post with a tag) and what isn't included, but they haven't been reviewed by a lawyer, and nothing checks that a post carries the tag.
- **Picture sync depends on the browser reporting its output latency.** Chrome does. Where a browser reports none, pulses land up to a few tens of milliseconds early; with Bluetooth headphones that don't report theirs, more.
- Contrast was measured on the previous version of these layouts (lowest 6.2:1 for text at rest). The new waiting line, chapter card and orb were not re-measured; the orb's number sits on its own dark core.
