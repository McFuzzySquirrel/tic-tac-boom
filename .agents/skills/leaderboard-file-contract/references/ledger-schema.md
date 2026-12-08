# Ledger schema

> Load when building, reading or debugging a leaderboard file or the stored ledger.

## File

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-12-09T12:00:00.000Z",
  "aliases": [
    {
      "name": "Sam",
      "plays": 3,
      "wins": 2,
      "draws": 0,
      "losses": 1,
      "blownUp": 1,
      "bombsSurvived": 4
    }
  ]
}
```

## Stored ledger

Key `tictacboom.ledger.v1`:

```json
{ "schemaVersion": 1, "aliases": [], "slots": { "X": "Sam", "O": "Ada" } }
```

Key `tictacboom.settings.v1` (separate because mute is a device setting, not a record):

```json
{ "muted": false }
```

## Field rules

| Field | Rule |
|-------|------|
| name | 1-16 characters after trim; Unicode letters, digits, space, hyphen, underscore; unique case-insensitively |
| plays | Integer >= 0 |
| wins, draws, losses | Integers >= 0 and sum exactly to plays |
| blownUp | Integer >= 0; own marks removed by bombs |
| bombsSurvived | Integer >= 0; detonations in the player's matches that removed no mark of theirs |

`exportedAt` is informational; import never uses it for ordering or deduplication. Alias order in the file carries no meaning because ranking is derived on load.
