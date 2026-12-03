/**
 * Offline render of the reveal piece → 16-bit stereo WAV.
 * Uses the same Mixer, Score and voices as the live engine, so the download
 * is the track you heard.
 *
 * Notes are scheduled half a bar at a time using OfflineAudioContext.suspend():
 * scheduling the whole piece up front would put thousands of not-yet-started
 * nodes into the live graph at once, which makes rendering many times slower.
 */
import type { Arrangement } from './mapping';
import { Mixer } from './mixer';
import { PIECE_SECONDS, PIECE_STEPS, Score } from './score';
import { BAR, STEP } from './theory';
import type { VoiceKit } from './voices';

const SAMPLE_RATE = 44100;
const TAIL = 3.5;
const LEAD_IN = 0.05;
const CHUNK = BAR / 4;
const AHEAD = 0.25;

export async function renderPiece(
  arr: Arrangement,
  onProgress?: (fraction: number) => void,
): Promise<AudioBuffer> {
  const duration = PIECE_SECONDS + TAIL + LEAD_IN;
  const ac = new OfflineAudioContext(2, Math.ceil(duration * SAMPLE_RATE), SAMPLE_RATE);
  const mixer = new Mixer(ac);
  const kit: VoiceKit = { ac, noise: mixer.noise, track: () => {} };
  const score = new Score(kit, mixer);
  score.setArrangement(arr, 0, true);
  mixer.master.gain.setValueAtTime(0.82, 0);

  let next = 0;
  const scheduleUntil = (time: number): void => {
    while (next < PIECE_STEPS && LEAD_IN + next * STEP < time) {
      score.scheduleStep(next, LEAD_IN + next * STEP, { mode: 'piece', pieceStep: next, typing: false });
      next++;
    }
  };
  scheduleUntil(CHUNK + AHEAD);
  for (let t = CHUNK; t < duration; t += CHUNK) {
    const at = t;
    ac.suspend(at).then(() => {
      scheduleUntil(at + CHUNK + AHEAD);
      onProgress?.(at / duration);
      ac.resume();
    });
  }
  const buffer = await ac.startRendering();
  onProgress?.(1);
  return buffer;
}

export function encodeWav(buffer: AudioBuffer): Blob {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytes = 44 + frames * channels * 2;
  const view = new DataView(new ArrayBuffer(bytes));
  const ascii = (offset: number, s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, bytes - 8, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, frames * channels * 2, true);

  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  // Fade the last 1.5 s so the file never ends on a cut.
  const fadeFrom = frames - Math.floor(buffer.sampleRate * 1.5);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    const fade = i > fadeFrom ? 1 - (i - fadeFrom) / (frames - fadeFrom) : 1;
    for (let c = 0; c < channels; c++) {
      const v = Math.max(-1, Math.min(1, data[c][i] * fade));
      view.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([view], { type: 'audio/wav' });
}
