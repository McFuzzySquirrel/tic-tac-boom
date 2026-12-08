# Rejection cases

> Load when adding an import rule or writing the table of invalid-file tests.

| # | Input | Expected reason points at |
|---|-------|---------------------------|
| 1 | 1,048,577-byte payload | File size |
| 2 | `{` or truncated JSON | JSON syntax |
| 3 | `"schemaVersion": 2` | Unsupported version |
| 4 | `"aliases": {}` | Aliases must be an array |
| 5 | 501 aliases | Too many aliases |
| 6 | 17-character name | Name length |
| 7 | `"Sam!"` | Name character set |
| 8 | `"plays": -1` | Negative counter |
| 9 | `"wins": 1.5` | Non-integer counter |
| 10 | plays 3, wins 2, draws 0, losses 0 | Sum mismatch |
| 11 | "Sam" plus "sam" | Duplicate alias |
| 12 | Missing `bombsSurvived` | Missing field |

## Accepted edge cases

- Empty `aliases` array with `schemaVersion: 1`.
- Unknown extra top-level fields and unknown extra entry fields, ignored.
- Zero plays, zero wins, zero every counter.
- `exportedAt` absent from an imported file? No: it is required by the schema; reject when missing.

## Test shape

Build each invalid payload as a literal string, write it to a `File` with the correct MIME type, and assert both the rejection and that the fake store received no write. One test per row keeps the failure name meaningful.
