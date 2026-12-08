/**
 * Random source selection for Tic Tac Boom.
 *
 * Production uses Math.random. A seeded, deterministic stream is used only when
 * a caller supplies a valid integer seed (typically parsed from the URL). This
 * module never reads the URL, DOM, storage or the clock itself.
 */

export type Rng = () => number;

const UINT32_RANGE = 0x1_0000_0000;
const SEED_MIX = 0x9e37_79b9;

/**
 * sfc32 seeded generator. Both halves of the safe-integer seed feed a
 * four-word state, so seeds such as -1 and 2^32 + 1 do not collapse together.
 * Every value is in [0, 1).
 */
export function createSeededRng(seed: number): Rng {
  if (!Number.isSafeInteger(seed)) {
    throw new RangeError(`Seed must be a safe integer; received ${String(seed)}.`);
  }

  const low = seed >>> 0;
  const high = Math.floor(seed / UINT32_RANGE) | 0;

  let a = low;
  let b = (high ^ SEED_MIX) >>> 0;
  let c = Math.imul(low ^ high, 0x85eb_ca6b) >>> 0;
  let d = (low + SEED_MIX) >>> 0;

  const next = (): number => {
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = (b ^ (b >>> 9)) >>> 0;
    b = (c + (c << 3)) >>> 0;
    c = ((((c << 21) | (c >>> 11)) >>> 0) + t) >>> 0;
    return t / UINT32_RANGE;
  };

  // Similar seeds need a few rounds before their streams diverge.
  for (let round = 0; round < 12; round += 1) {
    next();
  }

  return next;
}

/**
 * Build the active random source.
 * - Omitted or null seed: production Math.random.
 * - Integer seed: a deterministic seeded stream.
 * - Any other value: rejected instead of silently falling back.
 */
export function createRng(seed?: number | null): Rng {
  if (seed === undefined || seed === null) {
    return () => Math.random();
  }

  return createSeededRng(seed);
}

/**
 * Parse a seed query-parameter value. Only a signed, base-10, safe integer is
 * accepted; decimals, exponent forms, hex, blanks and out-of-range values are
 * rejected so the caller can fall back to Math.random.
 */
export function parseSeed(value: string | null | undefined): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) {
    return null;
  }

  const seed = Number(trimmed);
  if (!Number.isSafeInteger(seed)) {
    return null;
  }

  return seed === 0 ? 0 : seed;
}

/** Build the RNG from a raw seed parameter, defaulting to Math.random when invalid. */
export function createRngFromSeedParam(value: string | null | undefined): Rng {
  return createRng(parseSeed(value));
}
