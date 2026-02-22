/**
 * Synthesized game sound effects using Web Audio API.
 * No external audio files needed.
 */

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!audioCtx) audioCtx = new AudioContext();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

/** Short beep/tone helper */
function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "sine",
  volume = 0.3,
  detune = 0,
) {
  const ctx = getCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}

/** Play multiple tones in sequence */
function playSequence(
  notes: Array<{ freq: number; duration: number; delay: number; type?: OscillatorType; volume?: number }>,
) {
  for (const note of notes) {
    setTimeout(() => {
      playTone(note.freq, note.duration, note.type || "sine", note.volume ?? 0.25);
    }, note.delay);
  }
}

/** White noise burst (for dramatic effects) */
function playNoise(duration: number, volume = 0.1) {
  const ctx = getCtx();
  const bufferSize = ctx.sampleRate * duration;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize); // fade out
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

// ── Sound Effects ──────────────────────────────

/** 🔪 Kill - dramatic low stab */
export function sfxKill() {
  playNoise(0.15, 0.2);
  playTone(180, 0.4, "sawtooth", 0.2);
  setTimeout(() => playTone(100, 0.5, "sawtooth", 0.15), 100);
}

/** 🚨 Report - alarm siren (two-tone) */
export function sfxReport() {
  playSequence([
    { freq: 800, duration: 0.2, delay: 0, type: "square", volume: 0.15 },
    { freq: 600, duration: 0.2, delay: 200, type: "square", volume: 0.15 },
    { freq: 800, duration: 0.2, delay: 400, type: "square", volume: 0.15 },
    { freq: 600, duration: 0.2, delay: 600, type: "square", volume: 0.12 },
  ]);
}

/** 🔔 Ring bell - bright bell chime */
export function sfxBell() {
  playTone(880, 0.6, "sine", 0.2);
  playTone(1320, 0.4, "sine", 0.12);
  setTimeout(() => {
    playTone(880, 0.5, "sine", 0.15);
    playTone(1100, 0.3, "sine", 0.1);
  }, 300);
}

/** ✅ Task complete - cheerful rising notes */
export function sfxTask() {
  playSequence([
    { freq: 523, duration: 0.12, delay: 0, volume: 0.2 },
    { freq: 659, duration: 0.12, delay: 100, volume: 0.2 },
    { freq: 784, duration: 0.25, delay: 200, volume: 0.25 },
  ]);
}

/** 💥 Sabotage - buzzy descending */
export function sfxSabotage() {
  playTone(400, 0.3, "sawtooth", 0.15);
  setTimeout(() => playTone(250, 0.4, "sawtooth", 0.12), 150);
  playNoise(0.2, 0.08);
}

/** 👋 Exiled - dramatic whoosh down */
export function sfxExiled() {
  const ctx = getCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(600, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.8);
  gain.gain.setValueAtTime(0.2, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.8);
  playNoise(0.3, 0.06);
}

/** 🔧 Repair - ratchet clicks */
export function sfxRepair() {
  playSequence([
    { freq: 1000, duration: 0.05, delay: 0, type: "square", volume: 0.1 },
    { freq: 1200, duration: 0.05, delay: 80, type: "square", volume: 0.1 },
    { freq: 1400, duration: 0.08, delay: 160, type: "square", volume: 0.12 },
  ]);
}

/** 🗳️ Vote cast - soft click */
export function sfxVote() {
  playTone(700, 0.08, "sine", 0.15);
  setTimeout(() => playTone(900, 0.06, "sine", 0.1), 50);
}

/** 💬 Debate start - attention chime */
export function sfxDebateStart() {
  playSequence([
    { freq: 440, duration: 0.15, delay: 0, volume: 0.15 },
    { freq: 554, duration: 0.15, delay: 120, volume: 0.15 },
    { freq: 659, duration: 0.3, delay: 240, volume: 0.2 },
  ]);
}

/** 🏆 Game over - victory fanfare */
export function sfxVictory() {
  playSequence([
    { freq: 523, duration: 0.2, delay: 0, volume: 0.2 },
    { freq: 659, duration: 0.2, delay: 180, volume: 0.2 },
    { freq: 784, duration: 0.2, delay: 360, volume: 0.22 },
    { freq: 1047, duration: 0.6, delay: 540, volume: 0.3 },
  ]);
}

/** 🏃 Action phase start - march rhythm */
export function sfxActionStart() {
  playSequence([
    { freq: 330, duration: 0.1, delay: 0, type: "triangle", volume: 0.15 },
    { freq: 330, duration: 0.1, delay: 150, type: "triangle", volume: 0.12 },
    { freq: 440, duration: 0.2, delay: 300, type: "triangle", volume: 0.18 },
  ]);
}

/** 🗳️ Voting phase start */
export function sfxVotingStart() {
  playTone(660, 0.15, "sine", 0.15);
  setTimeout(() => playTone(880, 0.2, "sine", 0.18), 150);
}

/** Play SFX by action type key */
export function playSfx(type: string) {
  const map: Record<string, () => void> = {
    kill: sfxKill,
    report: sfxReport,
    ring_bell: sfxBell,
    task: sfxTask,
    sabotage: sfxSabotage,
    exiled: sfxExiled,
    repair: sfxRepair,
    vote: sfxVote,
    debate_start: sfxDebateStart,
    victory: sfxVictory,
    action_start: sfxActionStart,
    voting_start: sfxVotingStart,
  };
  map[type]?.();
}
