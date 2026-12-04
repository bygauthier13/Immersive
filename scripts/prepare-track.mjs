#!/usr/bin/env node
/**
 * Turns a folder of Logic bounces into what the site plays.
 *
 *   node scripts/prepare-track.mjs tracks/01-f-minor [--src <dir>] [--out <dir>]
 *
 * Reads   tracks/<id>/track.json   { "bpm": 130, "key": "F minor" }
 *         the bounces in tracks/<id>/source (sub-folders too). Accepted names:
 *           questions    q01.wav, 1.mp3, "Question 1.mp3" …
 *           transitions  t-q04-q05.wav, "transition to 5.mp3" …
 *           whole track  full.mp3, "Full track.mp3" …
 * Writes  public/tracks/<id>/q01.mp3 … (MP3s are copied untouched; WAVs are
 *         encoded to AAC), full.mp3 (the download) and manifest.json.
 *
 * Checks every bounce: length against the bar count, the tail, loudness and
 * peaks, and where each section sits in the whole track.
 * Needs ffmpeg and ffprobe on the PATH.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const positional = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const trackDir = resolve(positional[0] ?? 'tracks/01-f-minor');
const id = basename(trackDir);
const srcDir = resolve(flag('src') ?? join(trackDir, 'source'));
const outDir = resolve(flag('out') ?? join('public', 'tracks', id));
const config = JSON.parse(readFileSync(join(trackDir, 'track.json'), 'utf8'));
const bpm = Number(flag('bpm') ?? config.bpm);
if (!bpm) throw new Error('No tempo: set "bpm" in track.json');
const BAR = 240 / bpm;
const QUESTIONS = 15;
const qBars = config.questionBars ?? 8;
const tBars = config.transitionBars ?? 4;

const pad = (n) => String(n).padStart(2, '0');
const problems = [];
const warn = (msg) => problems.push(msg);

// ── Find the bounces ──
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(wav|mp3|aiff?|m4a)$/i.test(e.name) ? [join(dir, e.name)] : [],
  );
const all = walk(srcDir);
const stem = (f) => basename(f, extname(f)).trim().toLowerCase();
const findQuestion = (q) =>
  all.find((f) => new RegExp(`^(q0?${q}|0?${q}|question\\s*0?${q})$`).test(stem(f)));
const findTransition = (to) =>
  all.find((f) => new RegExp(`^(t-q0?${to - 1}-q0?${to}|transition\\s*(to\\s*)?0?${to})$`).test(stem(f)));
const fullSrc = all.find((f) => /^(full|full\s*track|whole\s*track|master)$/.test(stem(f)));

const parts = [];
for (let q = 1; q <= QUESTIONS; q++) {
  const t = q > 1 ? findTransition(q) : undefined;
  if (t) parts.push({ id: `t-q${pad(q - 1)}-q${pad(q)}`, src: t, kind: 'transition', after: q - 2, bars: tBars });
  const f = findQuestion(q);
  if (!f) throw new Error(`No bounce found for question ${q} in ${srcDir}`);
  parts.push({ id: `q${pad(q)}`, src: f, kind: 'question', question: q - 1, bars: qBars });
}
const used = new Set([...parts.map((p) => p.src), fullSrc]);
const unknown = all.filter((f) => !used.has(f));
if (unknown.length) warn(`Not used (name not recognised): ${unknown.map((f) => relative(srcDir, f)).join(', ')}`);

// ── Helpers ──
const probe = (file) => {
  const j = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=sample_rate,channels,bit_rate,bits_per_raw_sample:format=duration:format_tags', '-of', 'json', file], { encoding: 'utf8' }),
  );
  const s = j.streams[0];
  const tags = j.format.tags ?? {};
  const smpb = Object.entries(tags).find(([k]) => k.toLowerCase() === 'itunsmpb')?.[1];
  const info = {
    seconds: Number(j.format.duration),
    rate: Number(s.sample_rate),
    channels: s.channels,
    kbps: s.bit_rate ? Math.round(Number(s.bit_rate) / 1000) : null,
    bits: Number(s.bits_per_raw_sample) || null,
    delay: 0,
    length: null,
  };
  // Apple gapless info (Logic writes it): encoder delay, padding, true length.
  if (smpb) {
    const w = smpb.trim().split(/\s+/).map((x) => parseInt(x, 16));
    info.delay = w[1];
    info.length = w[3];
  }
  return info;
};
const pcm = (file, rate) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}`);
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.byteLength / 4));
};
const loudness = (file) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const tail = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  return { lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(tail)?.[1]), peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(tail)?.[1]) };
};
const rmsOf = (x, a, b) => {
  let s = 0;
  for (let i = Math.max(0, a); i < Math.min(x.length, b); i++) s += x[i] * x[i];
  return b > a ? Math.sqrt(s / (b - a)) : 0;
};
const db = (v) => (v > 0 ? 20 * Math.log10(v) : -120);

// ── Process each part ──
mkdirSync(outDir, { recursive: true });
let cursor = 0;
const rows = [];
for (const p of parts) {
  const info = probe(p.src);
  const content = p.bars * BAR;
  const seconds = info.length ? info.length / info.rate : info.seconds;
  const tail = seconds - content;
  p.start = cursor;
  cursor += content;
  if (tail < -0.01) warn(`${basename(p.src)}: ${seconds.toFixed(3)} s is shorter than ${p.bars} bars at ${bpm} BPM (${content.toFixed(3)} s).`);
  if (tail > 10) warn(`${basename(p.src)}: ${tail.toFixed(1)} s longer than ${p.bars} bars. Check the bar count or tempo.`);
  const { lufs, peak } = loudness(p.src);
  p.lufs = lufs;
  if (peak > -0.1) warn(`${basename(p.src)}: peaks at ${peak.toFixed(1)} dBFS.`);

  const ext = extname(p.src).toLowerCase();
  if (ext === '.mp3') {
    // Already a web format: copied untouched, no second encode.
    p.file = `${p.id}.mp3`;
    copyFileSync(p.src, join(outDir, p.file));
    p.delay = info.delay;
    p.length = info.length ?? Math.round(info.seconds * info.rate);
    p.rate = info.rate;
  } else {
    p.file = `${p.id}.m4a`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', p.src, '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', join(outDir, p.file)]);
    p.delay = 1024; // AAC priming
    p.length = Math.round(seconds * 48000);
    p.rate = 48000;
  }
  p.bytes = statSync(join(outDir, p.file)).size;
  rows.push(
    `${p.id.padEnd(10)} ${basename(p.src).padEnd(22)} ${p.bars} bars  ${seconds.toFixed(3).padStart(7)} s  tail ${tail.toFixed(2).padStart(5)} s  ${info.rate} Hz  ${info.kbps ? `${info.kbps} kbps` : `${info.bits ?? '?'}-bit`}  ${lufs.toFixed(1).padStart(6)} LUFS  peak ${peak.toFixed(1).padStart(5)} dBFS`,
  );
}

const tails = parts.filter((p) => p.length / p.rate - p.bars * BAR > 0.05).length;
if (tails === 0) warn('No section has a tail: each loop restarts dry (reverb and delay are cut at the loop point). Re-bounce with “Include Audio Tail” for seamless loops.');

// ── The whole track (the download) ──
const full = join(outDir, 'full.mp3');
let fullInfo;
if (fullSrc) {
  fullInfo = probe(fullSrc);
  if (extname(fullSrc).toLowerCase() === '.mp3') copyFileSync(fullSrc, full);
  else execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', fullSrc, '-c:a', 'libmp3lame', '-b:a', '320k', full]);
  const fullSeconds = fullInfo.length ? fullInfo.length / fullInfo.rate : fullInfo.seconds;
  if (Math.abs(fullSeconds - cursor) > 0.05) warn(`Full track is ${fullSeconds.toFixed(2)} s; the sections add up to ${cursor.toFixed(2)} s.`);

  // Does each section match its place in the whole track?
  const R = 12000;
  const whole = pcm(fullSrc, R);
  const skip = Math.round((fullInfo.delay / fullInfo.rate) * R);
  for (const p of parts) {
    const x = pcm(p.src, R);
    const off = Math.round((p.delay / p.rate) * R);
    const n = Math.round(p.bars * BAR * R);
    const s = skip + Math.round(p.start * R);
    let diff = 0;
    let ref = 0;
    for (let i = 0; i < n && s + i < whole.length; i++) {
      const d = (x[off + i] ?? 0) - whole[s + i];
      diff += d * d;
      ref += whole[s + i] * whole[s + i];
    }
    p.match = db(Math.sqrt(diff / Math.max(ref, 1e-12)));
    if (p.match > -14) warn(`${p.id} (${basename(p.src)}) differs from bars ${(p.start / BAR).toFixed(0)}–${((p.start / BAR) + p.bars).toFixed(0)} of the full track (${p.match.toFixed(0)} dB). Same mix?`);
    void rmsOf;
  }
} else {
  warn('No full track found: the download needs one (full.mp3).');
}

const manifest = {
  id,
  title: config.title ?? null,
  key: config.key ?? null,
  bpm,
  bar: BAR,
  parts: parts.map((p) => ({
    id: p.id,
    file: p.file,
    kind: p.kind,
    ...(p.kind === 'question' ? { question: p.question } : { after: p.after }),
    bars: p.bars,
    start: Number(p.start.toFixed(5)),
    rate: p.rate,
    delay: p.delay,
    length: p.length,
    bytes: p.bytes,
  })),
  full: fullSrc ? { file: 'full.mp3', seconds: Number(((fullInfo.length ?? fullInfo.seconds * fullInfo.rate) / fullInfo.rate).toFixed(3)), bytes: statSync(full).size } : null,
};
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const louds = parts.map((p) => p.lufs).filter(Number.isFinite);
console.log(rows.join('\n'));
if (fullSrc) console.log('\nMatch with the full track (lower is closer):', parts.map((p) => `${p.id} ${p.match.toFixed(0)}`).join(' · '));
console.log(`\nLoudness across sections: ${Math.min(...louds).toFixed(1)} to ${Math.max(...louds).toFixed(1)} LUFS`);
console.log(`Sections: ${(parts.reduce((n, p) => n + p.bytes, 0) / 1e6).toFixed(1)} MB${manifest.full ? ` · full.mp3: ${(manifest.full.bytes / 1e6).toFixed(1)} MB, ${Math.floor(manifest.full.seconds / 60)}:${String(Math.round(manifest.full.seconds % 60)).padStart(2, '0')}` : ''}`);
console.log(problems.length ? `\nTo check:\n- ${problems.join('\n- ')}` : '\nAll bounces look right.');
