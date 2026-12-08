/**
 * Synthesized sound cues for Tic Tac Boom.
 *
 * Every cue is generated with the Web Audio API: oscillators, a noise buffer,
 * gain envelopes and filters. No audio file, URL or remote media is referenced,
 * so the game keeps its zero-network guarantee.
 *
 * The context is created lazily. Nothing constructs an AudioContext at import
 * time or on mount; it is only created from {@link AudioEngine.unlock} or
 * {@link AudioEngine.play}, both of which are called from a user gesture (a
 * pointerdown/keydown listener, a placement click or the mute button). When the
 * API is missing, the context is suspended or any node throws, the engine
 * silently does nothing: sound never blocks a turn or surfaces an error.
 *
 * Mute is checked at play time and on every scheduled voice, so muting during
 * a fuse stops that fuse immediately rather than only future cues.
 */

import { SETTINGS_STORAGE_KEY } from "../leaderboard/store";

/** The five cues, one per gameplay event. */
export type AudioCue = "placement" | "fuse" | "boom" | "fizzle" | "fanfare";

/**
 * Cue lengths in milliseconds. Every cue is under 500ms and none loops.
 * The fuse is a short rising sweep that punctuates the start of the 900ms
 * telegraph; the sequence, not the cue, owns the detonation timing.
 */
export const CUE_DURATIONS_MS = {
  placement: 120,
  fuse: 450,
  boom: 350,
  fizzle: 250,
  fanfare: 450,
} as const satisfies Record<AudioCue, number>;

/**
 * Peak gains. The boom is the loudest cue and the placement the quietest, so
 * the mix stays balanced without a per-cue volume control.
 */
export const CUE_GAINS = {
  placement: 0.2,
  fuse: 0.35,
  boom: 0.8,
  fizzle: 0.25,
  fanfare: 0.4,
} as const satisfies Record<AudioCue, number>;

/** The fade floor for exponential ramps; true zero is invalid for Web Audio. */
const SILENCE = 0.0001;

/** A scheduled voice, kept so mute can stop nodes that are already playing. */
interface ActiveVoice {
  cue: AudioCue;
  source: AudioScheduledSourceNode;
  nodes: AudioNode[];
}

/** The injectable context factory; tests pass a stub instead of Chromium. */
export type AudioContextFactory = () => AudioContext | null;

export interface AudioEngineOptions {
  /** Defaults to `new AudioContext()` when the browser exposes it. */
  contextFactory?: AudioContextFactory | undefined;
  /** Initial mute state; the match screen supplies the persisted setting. */
  muted?: boolean | undefined;
}

/** The small surface the match screen uses; no caller touches nodes directly. */
export interface AudioEngine {
  /** Create/resume the context. Call from inside a user gesture. */
  unlock(): void;
  /** Schedule one cue; returns immediately and never throws. */
  play(cue: AudioCue): void;
  /** Stop active voices, all of them or one cue, without throwing. */
  stop(cue?: AudioCue): void;
  /** Mute or unmute and apply it to voices already sounding. */
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  /** Stop everything and close the context; used by tests and teardown. */
  dispose(): void;
}

/**
 * The browser factory. It is only reached from a gesture because the engine
 * defers creation until {@link AudioEngine.unlock} or {@link AudioEngine.play}.
 */
function defaultContextFactory(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const scope = window as unknown as {
    AudioContext?: typeof AudioContext | undefined;
    webkitAudioContext?: typeof AudioContext | undefined;
  };
  const Constructor = scope.AudioContext ?? scope.webkitAudioContext;
  if (typeof Constructor !== "function") {
    return null;
  }
  return new Constructor();
}

/** Resume a suspended context, swallowing autoplay and permission failures. */
function attemptResume(context: AudioContext): void {
  try {
    if (context.state === "suspended") {
      const resumed = context.resume();
      if (resumed && typeof resumed.catch === "function") {
        resumed.catch(() => undefined);
      }
    }
  } catch {
    // A context that refuses to resume is simply silent.
  }
}

/** A mono white-noise buffer used by the boom and fizzle. */
function createNoiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Connect and start a source, then register it for mute and natural-end
 * cleanup. `start` and `stop` may throw on an unavailable context; the caller
 * wraps the whole cue in a try/catch so one failure never escapes.
 */
function startVoice(
  cue: AudioCue,
  source: AudioScheduledSourceNode,
  nodes: AudioNode[],
  startAt: number,
  durationSeconds: number,
  active: Set<ActiveVoice>,
): void {
  const voice: ActiveVoice = { cue, source, nodes };
  source.onended = () => {
    active.delete(voice);
  };
  source.start(startAt);
  source.stop(startAt + durationSeconds);
  active.add(voice);
}

function scheduleBlip(
  context: AudioContext,
  cue: AudioCue,
  frequency: number,
  startAt: number,
  durationSeconds: number,
  peak: number,
  type: OscillatorType,
  active: Set<ActiveVoice>,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  gain.gain.setValueAtTime(peak, startAt);
  gain.gain.exponentialRampToValueAtTime(SILENCE, startAt + durationSeconds);
  oscillator.connect(gain);
  gain.connect(context.destination);
  startVoice(cue, oscillator, [gain], startAt, durationSeconds, active);
}

/** Two short sine blips, 660Hz then 880Hz, with a fast decay. */
function schedulePlacement(context: AudioContext, startAt: number, active: Set<ActiveVoice>): void {
  const durationSeconds = CUE_DURATIONS_MS.placement / 1000;
  const peak = CUE_GAINS.placement;
  scheduleBlip(context, "placement", 660, startAt, durationSeconds, peak, "sine", active);
  // The second blip begins halfway through the 120ms cue.
  scheduleBlip(
    context,
    "placement",
    880,
    startAt + durationSeconds / 2,
    durationSeconds / 2,
    peak,
    "sine",
    active,
  );
}

/** A rising sine sweep from 300Hz to 900Hz with a soft gain rise. */
function scheduleFuse(context: AudioContext, startAt: number, active: Set<ActiveVoice>): void {
  const durationSeconds = CUE_DURATIONS_MS.fuse / 1000;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(300, startAt);
  oscillator.frequency.linearRampToValueAtTime(900, startAt + durationSeconds);
  gain.gain.setValueAtTime(0.1, startAt);
  gain.gain.linearRampToValueAtTime(CUE_GAINS.fuse, startAt + durationSeconds * 0.8);
  gain.gain.exponentialRampToValueAtTime(SILENCE, startAt + durationSeconds);
  oscillator.connect(gain);
  gain.connect(context.destination);
  startVoice("fuse", oscillator, [gain], startAt, durationSeconds, active);
}

/** A low-passed white-noise burst with a fast exponential decay. */
function scheduleBoom(context: AudioContext, startAt: number, active: Set<ActiveVoice>): void {
  const durationSeconds = CUE_DURATIONS_MS.boom / 1000;
  const source = context.createBufferSource();
  source.buffer = createNoiseBuffer(context, durationSeconds);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(400, startAt);
  const gain = context.createGain();
  gain.gain.setValueAtTime(CUE_GAINS.boom, startAt);
  gain.gain.exponentialRampToValueAtTime(SILENCE, startAt + durationSeconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  startVoice("boom", source, [filter, gain], startAt, durationSeconds, active);
}

/** A high-passed hiss, quiet and short. */
function scheduleFizzle(context: AudioContext, startAt: number, active: Set<ActiveVoice>): void {
  const durationSeconds = CUE_DURATIONS_MS.fizzle / 1000;
  const source = context.createBufferSource();
  source.buffer = createNoiseBuffer(context, durationSeconds);
  const filter = context.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(2000, startAt);
  const gain = context.createGain();
  gain.gain.setValueAtTime(CUE_GAINS.fizzle, startAt);
  gain.gain.exponentialRampToValueAtTime(SILENCE, startAt + durationSeconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  startVoice("fizzle", source, [filter, gain], startAt, durationSeconds, active);
}

/** Three ascending triangle notes, 523/659/784Hz, inside one 450ms cue. */
function scheduleFanfare(context: AudioContext, startAt: number, active: Set<ActiveVoice>): void {
  const totalSeconds = CUE_DURATIONS_MS.fanfare / 1000;
  const noteSeconds = totalSeconds / 3;
  const notes = [523, 659, 784] as const;
  notes.forEach((frequency, index) => {
    scheduleBlip(
      context,
      "fanfare",
      frequency,
      startAt + noteSeconds * index,
      noteSeconds,
      CUE_GAINS.fanfare,
      "triangle",
      active,
    );
  });
}

function scheduleCue(
  context: AudioContext,
  cue: AudioCue,
  startAt: number,
  active: Set<ActiveVoice>,
): void {
  switch (cue) {
    case "placement":
      schedulePlacement(context, startAt, active);
      return;
    case "fuse":
      scheduleFuse(context, startAt, active);
      return;
    case "boom":
      scheduleBoom(context, startAt, active);
      return;
    case "fizzle":
      scheduleFizzle(context, startAt, active);
      return;
    case "fanfare":
      scheduleFanfare(context, startAt, active);
      return;
  }
}

/**
 * Build an audio engine. No context is created until the first gesture calls
 * `unlock()` or the first cue calls `play()`.
 */
export function createAudioEngine(options: AudioEngineOptions = {}): AudioEngine {
  const contextFactory = options.contextFactory ?? defaultContextFactory;
  const active = new Set<ActiveVoice>();
  let context: AudioContext | null = null;
  let contextRequested = false;
  let muted = options.muted ?? false;

  function ensureContext(): AudioContext | null {
    if (contextRequested) {
      return context;
    }
    contextRequested = true;
    try {
      context = contextFactory();
    } catch {
      context = null;
    }
    return context;
  }

  function stopVoices(cue?: AudioCue): void {
    for (const voice of Array.from(active)) {
      if (cue !== undefined && voice.cue !== cue) {
        continue;
      }
      active.delete(voice);
      try {
        voice.source.onended = null;
        voice.source.stop();
      } catch {
        // Stopping an already-ended source is harmless.
      }
      try {
        voice.source.disconnect();
      } catch {
        // Disconnecting a disconnected node is harmless.
      }
      for (const node of voice.nodes) {
        try {
          node.disconnect();
        } catch {
          // Disconnecting a disconnected node is harmless.
        }
      }
    }
  }

  return {
    unlock(): void {
      const audioContext = ensureContext();
      if (audioContext !== null) {
        attemptResume(audioContext);
      }
    },
    play(cue: AudioCue): void {
      if (muted) {
        return;
      }
      const audioContext = ensureContext();
      if (audioContext === null) {
        return;
      }
      attemptResume(audioContext);
      try {
        scheduleCue(audioContext, cue, audioContext.currentTime, active);
      } catch {
        // A failed cue is silence, never an error for the player.
      }
    },
    stop(cue?: AudioCue): void {
      stopVoices(cue);
    },
    setMuted(next: boolean): void {
      muted = next;
      if (muted) {
        // Apply immediately to every sounding voice, including a live fuse.
        stopVoices();
      }
    },
    isMuted(): boolean {
      return muted;
    },
    dispose(): void {
      stopVoices();
      const audioContext = context;
      context = null;
      contextRequested = false;
      if (audioContext !== null) {
        try {
          void audioContext.close();
        } catch {
          // Closing a context that is already closed is harmless.
        }
      }
    },
  };
}

let sharedEngine: AudioEngine | null = null;

/** The match screen's engine, created without touching the AudioContext. */
export function getSharedAudioEngine(): AudioEngine {
  if (sharedEngine === null) {
    sharedEngine = createAudioEngine();
  }
  return sharedEngine;
}

/** Test hook: tear the singleton down so each test starts silent. */
export function resetSharedAudioEngine(): void {
  sharedEngine?.dispose();
  sharedEngine = null;
}

/** The minimal storage surface mute persistence needs. */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultSettingsStorage(): SettingsStorage | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Read `tictacboom.settings.v1`. Anything missing, corrupt or of the wrong
 * shape means unmuted: the default is always sound on.
 */
export function readMutedSetting(
  storage: SettingsStorage | null = defaultSettingsStorage(),
): boolean {
  if (storage === null) {
    return false;
  }
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === null) {
      return false;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return false;
    }
    return (parsed as { muted?: unknown }).muted === true;
  } catch {
    return false;
  }
}

/**
 * Persist the mute choice under `tictacboom.settings.v1`, preserving any other
 * settings already stored there. Storage failures stay silent: mute still
 * applies for this session even when it cannot be remembered.
 */
export function writeMutedSetting(
  muted: boolean,
  storage: SettingsStorage | null = defaultSettingsStorage(),
): void {
  if (storage === null) {
    return;
  }
  try {
    let settings: Record<string, unknown> = {};
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        settings = { ...(parsed as Record<string, unknown>) };
      }
    }
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...settings, muted }));
  } catch {
    // The player never sees a storage failure for a presentation setting.
  }
}
