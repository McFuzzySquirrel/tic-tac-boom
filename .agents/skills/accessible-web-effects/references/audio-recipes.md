# Audio recipes

> Load when adding a cue, retuning volume, or debugging silence under autoplay policy.

All cues are synthesized with oscillators or noise buffers; no files are fetched.

| Cue | Recipe | Length |
|-----|--------|--------|
| Placement | Two short sine blips, 660Hz then 880Hz, fast decay | 120ms |
| Fuse | Sine sweep 300Hz to 900Hz with slight vibrato | 900ms |
| Boom | White-noise buffer through a lowpass at 400Hz with exponential decay | 350ms |
| Fizzle | White-noise buffer through a highpass at 2kHz, quiet | 250ms |
| Win fanfare | Three ascending triangle notes, 523/659/784Hz | 450ms |

## Wiring

```ts
const audio = createAudio({ getMuted: () => muted, contextFactory: () => new AudioContext() });
audio.unlock();          // call inside the Start match click handler
audio.play("fuse");      // returns immediately when muted or unavailable
```

## Balance

- Boom loudest, around 0.8 gain; placement around 0.2; fizzle around 0.25; fuse ramps 0.1 to 0.35.
- No looping, no ambient bed, no sound after the match ends except the fanfare.
- On mute, stop and disconnect nodes that are already scheduled rather than only skipping future calls.
