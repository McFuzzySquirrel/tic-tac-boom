import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MAX_ALIASES,
  MAX_IMPORT_BYTES,
  createLeaderboardFile,
  downloadLeaderboardFile,
  exportFileName,
  parseLeaderboardFile,
  parseLeaderboardText,
  serializeLeaderboardFile,
  type DownloadAnchor,
  type LeaderboardParseResult,
} from "./io";
import type { LedgerEntry } from "./store";

const EXPORTED_AT = "2026-12-09T12:00:00.000Z";

function entry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    name: "Sam",
    plays: 3,
    wins: 2,
    draws: 0,
    losses: 1,
    blownUp: 1,
    bombsSurvived: 4,
    ...overrides,
  };
}

function ledgerFile(aliases: unknown[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    schemaVersion: 1,
    exportedAt: EXPORTED_AT,
    aliases,
    ...extra,
  });
}

function rejectedReason(result: LeaderboardParseResult): string {
  expect(result.ok).toBe(false);
  if (result.ok) {
    throw new Error("Expected the file to be rejected");
  }
  expect(result.reason.length).toBeGreaterThan(0);
  return result.reason;
}

function acceptedEntries(result: LeaderboardParseResult): LedgerEntry[] {
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result.entries;
}

/** A valid file whose UTF-8 length is exactly `byteLength` bytes. */
function textOfSize(byteLength: number): string {
  const prefix =
    `{"schemaVersion":1,"exportedAt":"${EXPORTED_AT}","aliases":[],"pad":"`;
  const suffix = '"}';
  const baseLength = new TextEncoder().encode(prefix + suffix).byteLength;
  expect(baseLength).toBeLessThanOrEqual(byteLength);
  return `${prefix}${"x".repeat(byteLength - baseLength)}${suffix}`;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("leaderboard file serialization", () => {
  it("writes schemaVersion 1, an ISO exportedAt and every alias including zero wins", () => {
    const zeroWins = entry({
      name: "Ada",
      plays: 2,
      wins: 0,
      draws: 1,
      losses: 1,
      blownUp: 0,
      bombsSurvived: 2,
    });
    const now = new Date(EXPORTED_AT);

    const file = createLeaderboardFile([entry(), zeroWins], now);

    expect(file.schemaVersion).toBe(1);
    expect(file.exportedAt).toBe(EXPORTED_AT);
    expect(Number.isNaN(Date.parse(file.exportedAt))).toBe(false);
    expect(file.aliases).toEqual([entry(), zeroWins]);
    expect(file.aliases).toHaveLength(2);
  });

  it("keeps only the contract fields and does not mutate the supplied entries", () => {
    const source = entry() as LedgerEntry & { extra?: string };
    source.extra = "ignored";
    const snapshot = { ...source };

    const file = createLeaderboardFile([source], new Date(EXPORTED_AT));

    expect(file.aliases[0]).toEqual(entry());
    expect(source).toEqual(snapshot);
  });

  it("round-trips serialized entries back to identical counters", () => {
    const entries = [
      entry(),
      entry({ name: "Ada", plays: 0, wins: 0, draws: 0, losses: 0, blownUp: 0, bombsSurvived: 0 }),
      entry({ name: "Grace", plays: 4, wins: 1, draws: 2, losses: 1, blownUp: 3, bombsSurvived: 7 }),
    ];

    const text = serializeLeaderboardFile(entries, new Date(EXPORTED_AT));
    const parsed = acceptedEntries(parseLeaderboardText(text));

    expect(parsed).toEqual(entries);
    expect(JSON.parse(text)).toMatchObject({ schemaVersion: 1, exportedAt: EXPORTED_AT });
  });
});

describe("export file name", () => {
  it("uses the local export date and zero-pads month and day", () => {
    expect(exportFileName(new Date(2026, 11, 9, 23, 30))).toBe(
      "tic-tac-boom-leaderboard-2026-12-09.json",
    );
    expect(exportFileName(new Date(2026, 0, 5, 0, 1))).toBe(
      "tic-tac-boom-leaderboard-2026-01-05.json",
    );
  });
});

describe("leaderboard download", () => {
  it("clicks a dated anchor, revokes afterwards and carries the full ledger", async () => {
    const click = vi.fn();
    const anchor: DownloadAnchor = {
      href: "",
      download: "",
      click,
    };
    const revokeObjectUrl = vi.fn();
    let scheduled: (() => void) | null = null;
    const blobs: Blob[] = [];
    const entries = [entry(), entry({ name: "Ada", plays: 1, wins: 0, draws: 1, losses: 0 })];

    const result = downloadLeaderboardFile(entries, {
      now: new Date(2026, 11, 9, 9, 15),
      createAnchor: () => anchor,
      createObjectUrl: (blob) => {
        blobs.push(blob);
        return "blob:leaderboard";
      },
      revokeObjectUrl,
      scheduleRevoke: (revoke) => {
        scheduled = revoke;
      },
    });

    expect(result).toEqual({
      ok: true,
      fileName: "tic-tac-boom-leaderboard-2026-12-09.json",
      url: "blob:leaderboard",
    });
    expect(click).toHaveBeenCalledTimes(1);
    expect(anchor.href).toBe("blob:leaderboard");
    expect(anchor.download).toBe("tic-tac-boom-leaderboard-2026-12-09.json");
    expect(revokeObjectUrl).not.toHaveBeenCalled();
    expect(scheduled).not.toBeNull();

    const blob = blobs[0];
    expect(blob).toBeDefined();
    const downloaded = acceptedEntries(parseLeaderboardText(await blob!.text()));
    expect(downloaded).toEqual(entries);

    scheduled!();
    expect(revokeObjectUrl).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:leaderboard");
  });

  it("reports a readable failure when no object URL can be created", () => {
    const click = vi.fn();
    const result = downloadLeaderboardFile([entry()], {
      createAnchor: () => ({ href: "", download: "", click }),
      createObjectUrl: () => {
        throw new Error("URL API unavailable");
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/could not be downloaded/i);
    }
    expect(click).not.toHaveBeenCalled();
  });

  it("revokes the object URL even when the click fails", () => {
    const revokeObjectUrl = vi.fn();
    let scheduled: (() => void) | null = null;
    const result = downloadLeaderboardFile([entry()], {
      createAnchor: () => ({
        href: "",
        download: "",
        click: () => {
          throw new Error("download blocked");
        },
      }),
      createObjectUrl: () => "blob:blocked",
      revokeObjectUrl,
      scheduleRevoke: (revoke) => {
        scheduled = revoke;
      },
    });

    expect(result.ok).toBe(false);
    scheduled!();
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:blocked");
  });
});

describe("leaderboard import acceptance", () => {
  it("accepts unknown top-level and entry fields while ignoring them", () => {
    const text = ledgerFile(
      [
        {
          ...entry(),
          favouriteColour: "blue",
          nested: { anything: true },
        },
      ],
      { generator: "a future exporter", notes: ["ignored"] },
    );

    const entries = acceptedEntries(parseLeaderboardText(text));

    expect(entries).toEqual([entry()]);
  });

  it("accepts an empty aliases array", () => {
    expect(acceptedEntries(parseLeaderboardText(ledgerFile([])))).toEqual([]);
  });

  it("accepts zero counters and a zero-play alias", () => {
    const zero = entry({
      name: "Ada",
      plays: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      blownUp: 0,
      bombsSurvived: 0,
    });

    expect(acceptedEntries(parseLeaderboardText(ledgerFile([zero])))).toEqual([zero]);
  });

  it("accepts a 16-character name and an internal space, hyphen and underscore", () => {
    const name = "A_b-c d 12345678";
    expect(Array.from(name)).toHaveLength(16);
    const text = ledgerFile([entry({ name })]);

    expect(acceptedEntries(parseLeaderboardText(text))[0]?.name).toBe(name);
  });

  it("preserves the display spelling, including surrounding whitespace", () => {
    const text = ledgerFile([entry({ name: "  SaM  " })]);

    expect(acceptedEntries(parseLeaderboardText(text))[0]?.name).toBe("  SaM  ");
  });

  it("accepts a file that is exactly 1 MiB", () => {
    const text = textOfSize(MAX_IMPORT_BYTES);
    expect(new TextEncoder().encode(text).byteLength).toBe(MAX_IMPORT_BYTES);

    expect(acceptedEntries(parseLeaderboardText(text))).toEqual([]);
  });

  it("reads and validates a File", async () => {
    const file = new File([ledgerFile([entry()])], "board.json", {
      type: "application/json",
    });

    const entries = acceptedEntries(await parseLeaderboardFile(file));

    expect(entries).toEqual([entry()]);
  });
});

describe("leaderboard import rejections", () => {
  it("rejects a file just over 1 MiB by byte length without parsing it", () => {
    const text = textOfSize(MAX_IMPORT_BYTES + 1);

    const reason = rejectedReason(parseLeaderboardText(text));

    expect(reason).toMatch(/1 MiB/i);
  });

  it("rejects a file just over 1 MiB before reading it", async () => {
    const text = textOfSize(MAX_IMPORT_BYTES + 1);
    const file = new File([text], "too-big.json", { type: "application/json" });
    expect(file.size).toBe(MAX_IMPORT_BYTES + 1);
    const read = vi.spyOn(file, "text");

    const reason = rejectedReason(await parseLeaderboardFile(file));

    expect(reason).toMatch(/1 MiB/i);
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON", () => {
    expect(rejectedReason(parseLeaderboardText("{"))).toMatch(/valid JSON/i);
    expect(rejectedReason(parseLeaderboardText("not json at all"))).toMatch(/valid JSON/i);
  });

  it("rejects a top-level value that is not an object", () => {
    expect(rejectedReason(parseLeaderboardText("null"))).toMatch(/leaderboard file/i);
    expect(rejectedReason(parseLeaderboardText("[]"))).toMatch(/leaderboard file/i);
  });

  it("rejects an unsupported schemaVersion", () => {
    const text = JSON.stringify({ schemaVersion: 2, exportedAt: EXPORTED_AT, aliases: [] });

    expect(rejectedReason(parseLeaderboardText(text))).toMatch(/schema version/i);
  });

  it("rejects a missing or non-ISO exportedAt timestamp", () => {
    const missing = JSON.stringify({ schemaVersion: 1, aliases: [] });
    const malformed = JSON.stringify({
      schemaVersion: 1,
      exportedAt: "9 December 2026",
      aliases: [],
    });

    expect(rejectedReason(parseLeaderboardText(missing))).toMatch(/exportedAt/i);
    expect(rejectedReason(parseLeaderboardText(malformed))).toMatch(/exportedAt/i);
  });

  it("rejects aliases that are not an array", () => {
    const text = JSON.stringify({ schemaVersion: 1, exportedAt: EXPORTED_AT, aliases: {} });

    expect(rejectedReason(parseLeaderboardText(text))).toMatch(/aliases array/i);
  });

  it("rejects more than 500 aliases", () => {
    const aliases = Array.from({ length: MAX_ALIASES + 1 }, (_, index) =>
      entry({ name: `Player${index}`, plays: 0, wins: 0, draws: 0, losses: 0 }),
    );

    expect(rejectedReason(parseLeaderboardText(ledgerFile(aliases)))).toMatch(
      /more than 500 aliases/i,
    );
  });

  it("accepts exactly 500 aliases", () => {
    const aliases = Array.from({ length: MAX_ALIASES }, (_, index) =>
      entry({ name: `Player${index}`, plays: 0, wins: 0, draws: 0, losses: 0 }),
    );

    expect(acceptedEntries(parseLeaderboardText(ledgerFile(aliases)))).toHaveLength(MAX_ALIASES);
  });

  it("rejects a name longer than 16 characters", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ name: "A".repeat(17) })])))).toMatch(
      /alias name/i,
    );
  });

  it("rejects an empty or whitespace-only name", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ name: "" })])))).toMatch(
      /alias name/i,
    );
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ name: "   " })])))).toMatch(
      /alias name/i,
    );
  });

  it("rejects characters outside the allowed alias set", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ name: "Sam!" })])))).toMatch(
      /alias name/i,
    );
  });

  it("rejects control characters around an otherwise valid name", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ name: "Sam\n" })])))).toMatch(
      /alias name/i,
    );
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ name: "\tSam" })])))).toMatch(
      /alias name/i,
    );
  });

  it("rejects a non-string name", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ name: 42 as unknown as string })])))).toMatch(
      /alias name/i,
    );
  });

  it("rejects a negative counter", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ plays: -1 })])))).toMatch(
      /whole number/i,
    );
  });

  it("rejects a non-integer counter", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile([entry({ wins: 1.5 })])))).toMatch(
      /whole number/i,
    );
  });

  it("rejects a counter that is missing", () => {
    const { bombsSurvived: _omitted, ...withoutSurvived } = entry();
    expect(
      rejectedReason(parseLeaderboardText(ledgerFile([withoutSurvived]))),
    ).toMatch(/whole number/i);
  });

  it("rejects plays that do not equal wins plus draws plus losses", () => {
    const broken = entry({ plays: 3, wins: 2, draws: 0, losses: 0 });

    expect(rejectedReason(parseLeaderboardText(ledgerFile([broken])))).toMatch(
      /wins plus draws plus losses/i,
    );
  });

  it("rejects duplicate names that differ only by case", () => {
    const text = ledgerFile([entry({ name: "Sam" }), entry({ name: "sam" })]);

    expect(rejectedReason(parseLeaderboardText(text))).toMatch(/same name/i);
  });

  it("rejects duplicate names that differ only by surrounding whitespace", () => {
    const text = ledgerFile([entry({ name: "Sam" }), entry({ name: " SAM " })]);

    expect(rejectedReason(parseLeaderboardText(text))).toMatch(/same name/i);
  });

  it("rejects an alias entry that is not an object", () => {
    expect(rejectedReason(parseLeaderboardText(ledgerFile(["Sam"])))).toMatch(
      /invalid alias record/i,
    );
  });

  it("performs no storage write while rejecting a file", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    rejectedReason(parseLeaderboardText(ledgerFile([entry({ plays: -1 })])));

    expect(setItem).not.toHaveBeenCalled();
  });
});
