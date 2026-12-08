# Motion budgets

> Load when choosing or reviewing any duration, easing or reduced-motion variant.

| Effect | Standard | Reduced motion |
|--------|----------|----------------|
| Mark placement | 200ms scale 0.8 to 1.05 to 1 | No scale; instant |
| Winning line | Highlight sweep 300ms + celebration 600ms maximum | Static highlight and banner |
| Bomb telegraph | 900ms pulsing outline and rising fuse | Static highlight 250ms |
| Bomb burst | 400ms, shake two steps | Instant removal, no shake |
| Fizzle label | 400ms | 400ms, no puff animation |
| Whole detonation | 1.4s maximum | 250ms plus label |

## Rules

- Total input lock equals the telegraph plus burst; never add a separate delay.
- The board state changes at the burst boundary, so the fuse must end before the commit timer fires.
- Use `ease-out` for placement and `linear` for the fuse; celebratory bounce uses two keyframes only.
- Shake amplitude is 4px maximum so the 3x3 grid stays readable.
