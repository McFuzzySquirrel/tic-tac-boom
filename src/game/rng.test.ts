import { afterEach, describe, expect, it, vi } from "vitest";

import { createRng, createRngFromSeedParam, createSeededRng, parseSeed } from "./rng";

function take(rng: () => number, count: number): number[] {
  return Array.from({ length: count }, () => rng());
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseSeed", () => {
  const validSeeds: Array<[string, number]> = [
    ["0", 0],
    ["42", 42],
    ["-7", -7],
    ["+5", 5],
    ["00012", 12],
    [" 42 ", 42],
    [String(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER],
    [String(Number.MIN_SAFE_INTEGER), Number.MIN_SAFE_INTEGER],
  ];

  it.each(validSeeds)("accepts the integer parameter %j", (value, expected) => {
    expect(parseSeed(value)).toBe(expected);
  });

  const invalidSeeds: Array<[string, string | null]> = [
    ["empty", ""],
    ["blank", "   "],
    ["decimal", "1.5"],
    ["exponent", "1e3"],
    ["hex", "0x10"],
    ["word", "abc"],
    ["NaN", "NaN"],
    ["Infinity", "Infinity"],
    ["only a sign", "-"],
    ["above the safe range", "9007199254740992"],
    ["below the safe range", "-9007199254740992"],
  ];

  it.each(invalidSeeds)("rejects the %s parameter", (_label, value) => {
    expect(parseSeed(value)).toBeNull();
  });

  it("rejects a missing parameter", () => {
    expect(parseSeed(null)).toBeNull();
    expect(parseSeed(undefined)).toBeNull();
  });
});

describe("createRng", () => {
  it("uses Math.random when no seed is supplied", () => {
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.123456);

    const rng = createRng();

    expect(rng()).toBe(0.123456);
    expect(random).toHaveBeenCalledTimes(1);
  });

  it("uses Math.random when the seed is null", () => {
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.5);

    expect(createRng(null)()).toBe(0.5);
    expect(random).toHaveBeenCalledTimes(1);
  });

  it("does not call Math.random for an integer seed, including zero", () => {
    const random = vi.spyOn(Math, "random");

    take(createRng(0), 3);
    take(createRng(42), 3);

    expect(random).not.toHaveBeenCalled();
  });

  it("rejects a non-integer seed rather than silently using Math.random", () => {
    expect(() => createRng(1.5)).toThrow(RangeError);
    expect(() => createRng(Number.NaN)).toThrow(RangeError);
  });
});

describe("createSeededRng", () => {
  it("produces the same first ten values for the same seed", () => {
    for (const seed of [0, 1, 42, -7, 2 ** 40 + 3]) {
      expect(take(createSeededRng(seed), 10)).toEqual(take(createSeededRng(seed), 10));
    }
  });

  it("produces different first ten values for different seeds", () => {
    const seeds = [0, 1, 2, 42, 43, -1, 2 ** 32 + 1];
    const signatures = seeds.map((seed) => JSON.stringify(take(createSeededRng(seed), 10)));

    expect(new Set(signatures).size).toBe(seeds.length);
  });

  it("keeps every value inside [0, 1)", () => {
    for (const seed of [0, 1, 42, -7, Number.MAX_SAFE_INTEGER]) {
      for (const value of take(createSeededRng(seed), 1000)) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    }
  });

  it("keeps independent streams for two instances of the same seed", () => {
    const first = createSeededRng(99);
    const second = createSeededRng(99);

    const interleaved = [first(), second(), first(), second(), first(), second()];

    expect(interleaved[0]).toBe(interleaved[1]);
    expect(interleaved[2]).toBe(interleaved[3]);
    expect(interleaved[4]).toBe(interleaved[5]);
  });

  it("rejects a seed outside the safe integer range", () => {
    expect(() => createSeededRng(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
    expect(() => createSeededRng(Number.NaN)).toThrow(RangeError);
  });
});

describe("createRngFromSeedParam", () => {
  it("selects the seeded stream only for a valid integer parameter", () => {
    expect(take(createRngFromSeedParam("42"), 10)).toEqual(take(createRng(42), 10));
    expect(take(createRngFromSeedParam("0"), 10)).toEqual(take(createRng(0), 10));
  });

  it("falls back to Math.random for an invalid or missing parameter", () => {
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.25)
      .mockReturnValueOnce(0.75);

    expect(createRngFromSeedParam("not-a-seed")()).toBe(0.25);
    expect(createRngFromSeedParam(null)()).toBe(0.75);
    expect(random).toHaveBeenCalledTimes(2);
  });
});
