import { describe, expect, it, vi } from "vitest";

import { SETTINGS_STORAGE_KEY } from "../leaderboard/store";
import {
  CUE_DURATIONS_MS,
  CUE_GAINS,
  createAudioEngine,
  readMutedSetting,
  writeMutedSetting,
  type AudioCue,
} from "./audio";

class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
  cancelScheduledValues = vi.fn();
}

class FakeOscillator {
  type: OscillatorType = "sine";
  frequency = new FakeParam();
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
  onended: (() => void) | null = null;
}

class FakeGain {
  gain = new FakeParam();
  connect = vi.fn();
  disconnect = vi.fn();
}

class FakeFilter {
  type: BiquadFilterType = "lowpass";
  frequency = new FakeParam();
  Q = new FakeParam();
  connect = vi.fn();
  disconnect = vi.fn();
}

class FakeBufferSource {
  buffer: AudioBuffer | null = null;
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
  onended: (() => void) | null = null;
}

class FakeAudioContext {
  state: AudioContextState = "suspended";
  currentTime = 0;
  sampleRate = 48000;
  destination = {} as AudioDestinationNode;
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  filters: FakeFilter[] = [];
  bufferSources: FakeBufferSource[] = [];
  resume = vi.fn(() => {
    this.state = "running";
    return Promise.resolve();
  });
  close = vi.fn(() => {
    this.state = "closed";
    return Promise.resolve();
  });
  createOscillator = vi.fn(() => {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator as unknown as OscillatorNode;
  });
  createGain = vi.fn(() => {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain as unknown as GainNode;
  });
  createBiquadFilter = vi.fn(() => {
    const filter = new FakeFilter();
    this.filters.push(filter);
    return filter as unknown as BiquadFilterNode;
  });
  createBufferSource = vi.fn(() => {
    const source = new FakeBufferSource();
    this.bufferSources.push(source);
    return source as unknown as AudioBufferSourceNode;
  });
  createBuffer = vi.fn((channels: number, length: number, sampleRate: number) => {
    const data = new Float32Array(length);
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => data,
    } as unknown as AudioBuffer;
  });
}

function fakeContext() {
  const context = new FakeAudioContext();
  const factory = vi.fn(() => context as unknown as AudioContext);
  return { context, factory };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value);
    },
  };
}

const ALL_CUES: readonly AudioCue[] = ["placement", "fuse", "boom", "fizzle", "fanfare"];

describe("audio cue recipes", () => {
  it("keeps every cue under 500ms and balances the boom loudest and placement quietest", () => {
    for (const cue of ALL_CUES) {
      expect(CUE_DURATIONS_MS[cue]).toBeGreaterThan(0);
      expect(CUE_DURATIONS_MS[cue]).toBeLessThanOrEqual(500);
    }
    const gains = ALL_CUES.map((cue) => CUE_GAINS[cue]);
    expect(CUE_GAINS.boom).toBe(Math.max(...gains));
    expect(CUE_GAINS.placement).toBe(Math.min(...gains));
  });

  it("schedules the placement as two sine blips", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    engine.play("placement");

    expect(context.oscillators).toHaveLength(2);
    expect(context.oscillators.map((oscillator) => oscillator.type)).toEqual(["sine", "sine"]);
    expect(context.oscillators.every((oscillator) => oscillator.start.mock.calls.length === 1)).toBe(
      true,
    );
    expect(context.bufferSources).toHaveLength(0);
  });

  it("schedules the fuse as a single rising sine sweep", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    engine.play("fuse");

    expect(context.oscillators).toHaveLength(1);
    expect(context.oscillators[0]?.type).toBe("sine");
    expect(context.oscillators[0]?.frequency.linearRampToValueAtTime).toHaveBeenCalled();
  });

  it("schedules the boom as filtered noise through a 400Hz lowpass", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    engine.play("boom");

    expect(context.bufferSources).toHaveLength(1);
    expect(context.filters).toHaveLength(1);
    expect(context.filters[0]?.type).toBe("lowpass");
    expect(context.filters[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(400, 0);
  });

  it("schedules the fizzle as a 2kHz highpassed hiss", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    engine.play("fizzle");

    expect(context.bufferSources).toHaveLength(1);
    expect(context.filters[0]?.type).toBe("highpass");
    expect(context.filters[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(2000, 0);
  });

  it("schedules the fanfare as three ascending triangle notes", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    engine.play("fanfare");

    expect(context.oscillators).toHaveLength(3);
    expect(context.oscillators.map((oscillator) => oscillator.type)).toEqual([
      "triangle",
      "triangle",
      "triangle",
    ]);
    expect(
      context.oscillators.map((oscillator) => oscillator.frequency.setValueAtTime.mock.calls[0]),
    ).toEqual([
      [523, 0],
      [659, expect.any(Number)],
      [784, expect.any(Number)],
    ]);
  });
});

describe("audio context lifecycle", () => {
  it("does not create the AudioContext before a gesture", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    expect(factory).not.toHaveBeenCalled();
    expect(context.resume).not.toHaveBeenCalled();

    engine.unlock();

    expect(factory).toHaveBeenCalledTimes(1);
    expect(context.resume).toHaveBeenCalledTimes(1);

    // A second gesture reuses the same context.
    engine.unlock();
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it("resumes a suspended context and schedules every cue without throwing", () => {
    for (const cue of ALL_CUES) {
      const { context, factory } = fakeContext();
      expect(context.state).toBe("suspended");
      const engine = createAudioEngine({ contextFactory: factory });

      expect(() => engine.play(cue)).not.toThrow();
      expect(context.resume).toHaveBeenCalledTimes(1);
      expect(context.oscillators.length + context.bufferSources.length).toBeGreaterThan(0);
    }
  });

  it("stays silent when the AudioContext is unavailable or the factory throws", () => {
    const unavailable = createAudioEngine({ contextFactory: () => null });
    expect(() => unavailable.unlock()).not.toThrow();
    for (const cue of ALL_CUES) {
      expect(() => unavailable.play(cue)).not.toThrow();
    }

    const throwing = createAudioEngine({
      contextFactory: () => {
        throw new Error("no audio here");
      },
    });
    expect(() => throwing.unlock()).not.toThrow();
    expect(() => throwing.play("boom")).not.toThrow();
  });
});

describe("mute gate", () => {
  it("stops an in-progress fuse and suppresses every later cue", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    engine.play("fuse");
    const fuse = context.oscillators[0];
    expect(fuse).toBeDefined();
    const scheduledStops = fuse?.stop.mock.calls.length ?? 0;

    engine.setMuted(true);

    expect(engine.isMuted()).toBe(true);
    expect(fuse?.stop.mock.calls.length).toBeGreaterThan(scheduledStops);
    expect(fuse?.disconnect).toHaveBeenCalled();

    const nodesBefore = context.oscillators.length + context.bufferSources.length;
    for (const cue of ALL_CUES) {
      engine.play(cue);
    }
    expect(context.oscillators.length + context.bufferSources.length).toBe(nodesBefore);
  });

  it("plays cues again after unmuting", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory, muted: true });

    engine.play("boom");
    expect(context.bufferSources).toHaveLength(0);

    engine.setMuted(false);
    engine.play("boom");
    expect(context.bufferSources).toHaveLength(1);
  });

  it("stops only the requested cue", () => {
    const { context, factory } = fakeContext();
    const engine = createAudioEngine({ contextFactory: factory });

    engine.play("fuse");
    engine.play("fanfare");
    const fuse = context.oscillators[0];
    const firstFanfareNote = context.oscillators[1];
    const fuseStops = fuse?.stop.mock.calls.length ?? 0;
    const fanfareStops = firstFanfareNote?.stop.mock.calls.length ?? 0;

    engine.stop("fuse");

    expect(fuse?.stop.mock.calls.length).toBe(fuseStops + 1);
    expect(firstFanfareNote?.stop.mock.calls.length).toBe(fanfareStops);
  });
});

describe("mute persistence", () => {
  it("defaults to unmuted when the key is missing, corrupt or malformed", () => {
    expect(readMutedSetting(memoryStorage())).toBe(false);
    expect(
      readMutedSetting(memoryStorage({ [SETTINGS_STORAGE_KEY]: "not json" })),
    ).toBe(false);
    expect(
      readMutedSetting(memoryStorage({ [SETTINGS_STORAGE_KEY]: JSON.stringify({ muted: "yes" }) })),
    ).toBe(false);
    expect(
      readMutedSetting(memoryStorage({ [SETTINGS_STORAGE_KEY]: JSON.stringify({ muted: false }) })),
    ).toBe(false);
    expect(readMutedSetting(null)).toBe(false);
  });

  it("reads a stored mute and survives a reload through the settings key", () => {
    const storage = memoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({ muted: true }),
    });

    expect(readMutedSetting(storage)).toBe(true);

    writeMutedSetting(false, storage);
    expect(JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY) ?? "{}")).toEqual({ muted: false });
    expect(readMutedSetting(storage)).toBe(false);

    writeMutedSetting(true, storage);
    expect(readMutedSetting(storage)).toBe(true);
  });

  it("preserves other settings and swallows storage failures", () => {
    const storage = memoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({ muted: false, theme: "paper" }),
    });

    writeMutedSetting(true, storage);
    expect(JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY) ?? "{}")).toEqual({
      muted: true,
      theme: "paper",
    });

    const broken = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
      setItem: (): void => {
        throw new Error("blocked");
      },
    };
    expect(readMutedSetting(broken)).toBe(false);
    expect(() => writeMutedSetting(true, broken)).not.toThrow();
  });
});
