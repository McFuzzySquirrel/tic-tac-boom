# RNG boundaries and stubs

> Load when a test needs exact probability boundaries, a long stub sequence, or a repeating value.

Detonation rule: sample once per eligible turn and detonate when `value < 0.25`.

| Stub value | Outcome | Why |
|------------|---------|-----|
| 0.0 | detonate | Lowest possible sample |
| 0.2499 | detonate | Just inside the band |
| 0.25 | no detonation | Strictly-less comparison |
| 0.2501 | no detonation | Just outside |
| 0.999 | no detonation | Highest realistic sample |
| 1.0 | no detonation | Only reachable with a broken RNG; selection must still stay in 0-8 |

## Stub helpers

```ts
export function sequence(values: number[]): () => number {
  let index = 0;
  return () => {
    if (index >= values.length) throw new Error("RNG sequence exhausted");
    return values[index++]!;
  };
}

export function constant(value: number): () => number {
  return () => value;
}
```

A constant stub is appropriate for "always bombs" or "never bombs" journeys; a sequence stub is required whenever a test proves ordering.

## Seeded PRNG contract

- Input: one integer seed from the URL.
- Output: a deterministic stream of values in `[0, 1)`.
- Forbidden inputs: time, device entropy, call count saved in storage.
- Same seed and same move list must produce the same square choices and outcomes forever.
