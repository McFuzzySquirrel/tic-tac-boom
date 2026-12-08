/**
 * Leaderboard file codec.
 *
 * The exported file is the only backup a player has, so this module treats
 * every imported byte as hostile data: it checks the size before parsing,
 * validates the version, shape, names, counters and arithmetic, and returns a
 * typed result instead of throwing. It never reads or writes storage, so a
 * rejected file cannot alter the stored ledger.
 *
 * Downloads are driven through injectable DOM pieces. Unit tests supply a fake
 * anchor and object-URL factory and therefore never touch the real browser
 * download machinery.
 */

import type { LedgerEntry } from "./store";

/** The largest file, in bytes, that an import will consider (1 MiB). */
export const MAX_IMPORT_BYTES = 1024 * 1024;

/** The largest number of aliases a file may contain. */
export const MAX_ALIASES = 500;

const ALIAS_MAX_LENGTH = 16;
const ALIAS_PATTERN = /^[\p{L}\p{N} _-]+$/u;
const DOWNLOAD_PREFIX = "tic-tac-boom-leaderboard-";
const DOWNLOAD_SUFFIX = ".json";

/**
 * The versioned JSON contract from PRD Section 6.3. Alias order carries no
 * meaning because ranking is derived on load.
 */
export interface LeaderboardFile {
  schemaVersion: 1;
  /** ISO-8601 timestamp of the export. */
  exportedAt: string;
  aliases: LedgerEntry[];
}

/** A validated file: either the entries or a short, readable reason. */
export type LeaderboardParseResult =
  | { ok: true; entries: LedgerEntry[] }
  | { ok: false; reason: string };

/** A download attempt that either started or explains why it did not. */
export type LeaderboardDownloadResult =
  | { ok: true; fileName: string; url: string }
  | { ok: false; reason: string };

/** The minimal anchor surface a download needs; an `<a>` element satisfies it. */
export interface DownloadAnchor {
  href: string;
  download: string;
  click(): void;
  remove?(): void;
}

/** Injectable browser pieces so tests never open a real download. */
export interface LeaderboardDownloadOptions {
  /** Timestamp used for both `exportedAt` and the dated file name. */
  now?: Date;
  /** Anchor factory; defaults to a temporary `<a>` appended to the document. */
  createAnchor?: () => DownloadAnchor;
  /** Object-URL factory; defaults to `URL.createObjectURL`. */
  createObjectUrl?: (blob: Blob) => string;
  /** Object-URL revoker; defaults to `URL.revokeObjectURL`. */
  revokeObjectUrl?: (url: string) => void;
  /**
   * Schedules the revoke after the click has been dispatched. Defaults to the
   * next timer task, because revoking synchronously can cancel the download in
   * some browsers.
   */
  scheduleRevoke?: (revoke: () => void) => void;
}

const SIZE_REASON =
  "The file is larger than 1 MiB. Choose a smaller leaderboard file.";
const READ_REASON = "The file could not be read.";
const JSON_REASON = "The file is not valid JSON.";
const NOT_FILE_REASON = "The file is not a leaderboard file.";
const VERSION_REASON =
  "The file uses an unsupported schema version. Only version 1 files can be imported.";
const EXPORTED_AT_REASON =
  "The file is missing a valid ISO-8601 exportedAt timestamp.";
const ALIASES_REASON = "The file has no aliases array.";
const ALIAS_COUNT_REASON = `The file contains more than ${MAX_ALIASES} aliases.`;
const ENTRY_REASON = "The file contains an invalid alias record.";
const NAME_REASON =
  "An alias name must be 1-16 characters using letters, numbers, spaces, hyphens or underscores.";
function counterReason(name: string): string {
  return `Alias "${name}" has a counter that is not a whole number of zero or more.`;
}

function arithmeticReason(name: string): string {
  return `Alias "${name}" has plays that do not equal wins plus draws plus losses.`;
}

function duplicateReason(name: string): string {
  return `The file contains more than one alias with the same name ("${name}", ignoring case).`;
}
const DOWNLOAD_REASON = "The leaderboard file could not be downloaded.";

function reject(reason: string): LeaderboardParseResult {
  return { ok: false, reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/**
 * ISO-8601 date-time with a mandatory timezone designator. `toISOString`
 * always produces this shape; offsets are accepted because they are also
 * valid ISO-8601.
 */
const ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isIsoTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_TIMESTAMP.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

/** Case-insensitive identity used for duplicate detection. */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Validate an alias and keep its display spelling exactly as written. Length
 * and the character set are judged after trimming, so surrounding whitespace
 * never changes whether a name is legal; case is preserved for display.
 */
function readName(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  const length = Array.from(trimmed).length;
  if (
    length < 1 ||
    length > ALIAS_MAX_LENGTH ||
    !ALIAS_PATTERN.test(trimmed) ||
    !ALIAS_PATTERN.test(value)
  ) {
    return null;
  }
  return value;
}

type CounterResult =
  | { ok: true; value: Omit<LedgerEntry, "name"> }
  | { ok: false; reason: string };

function readCounters(
  candidate: Record<string, unknown>,
  name: string,
): CounterResult {
  const { plays, wins, draws, losses, blownUp, bombsSurvived } = candidate;
  if (
    !isCount(plays) ||
    !isCount(wins) ||
    !isCount(draws) ||
    !isCount(losses) ||
    !isCount(blownUp) ||
    !isCount(bombsSurvived)
  ) {
    return { ok: false, reason: counterReason(name) };
  }
  if (wins + draws + losses !== plays) {
    return { ok: false, reason: arithmeticReason(name) };
  }
  return { ok: true, value: { plays, wins, draws, losses, blownUp, bombsSurvived } };
}

function parsePayload(payload: unknown): LeaderboardParseResult {
  if (!isRecord(payload)) {
    return reject(NOT_FILE_REASON);
  }
  if (payload.schemaVersion !== 1) {
    return reject(VERSION_REASON);
  }
  if (!isIsoTimestamp(payload.exportedAt)) {
    return reject(EXPORTED_AT_REASON);
  }
  if (!Array.isArray(payload.aliases)) {
    return reject(ALIASES_REASON);
  }
  if (payload.aliases.length > MAX_ALIASES) {
    return reject(ALIAS_COUNT_REASON);
  }

  const entries: LedgerEntry[] = [];
  for (const candidate of payload.aliases) {
    if (!isRecord(candidate)) {
      return reject(ENTRY_REASON);
    }
    const name = readName(candidate.name);
    if (name === null) {
      return reject(NAME_REASON);
    }
    const counters = readCounters(candidate, name);
    if (!counters.ok) {
      return reject(counters.reason);
    }
    entries.push({ name, ...counters.value });
  }

  const seen = new Set<string>();
  for (const entry of entries) {
    const key = nameKey(entry.name);
    if (seen.has(key)) {
      return reject(duplicateReason(entry.name));
    }
    seen.add(key);
  }

  return { ok: true, entries };
}

/**
 * Parse leaderboard text. Checks the UTF-8 byte size before JSON parsing so a
 * hostile multi-megabyte payload is rejected without being decoded.
 */
export function parseLeaderboardText(text: string): LeaderboardParseResult {
  const byteLength = new TextEncoder().encode(text).byteLength;
  if (byteLength > MAX_IMPORT_BYTES) {
    return reject(SIZE_REASON);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return reject(JSON_REASON);
  }
  return parsePayload(payload);
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return await file.text();
  }
  return await new Promise<string>((resolve, rejectRead) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      resolve(typeof reader.result === "string" ? reader.result : "");
    });
    reader.addEventListener("error", () => {
      rejectRead(reader.error ?? new Error("file read failed"));
    });
    reader.readAsText(file);
  });
}

/**
 * Read and validate a chosen file. Rejects on `file.size` before reading, then
 * validates the text (which also re-checks the byte size).
 */
export async function parseLeaderboardFile(file: File): Promise<LeaderboardParseResult> {
  if (file.size > MAX_IMPORT_BYTES) {
    return reject(SIZE_REASON);
  }

  let text: string;
  try {
    text = await readFileText(file);
  } catch {
    return reject(READ_REASON);
  }
  return parseLeaderboardText(text);
}

function copyEntry(entry: LedgerEntry): LedgerEntry {
  return {
    name: entry.name,
    plays: entry.plays,
    wins: entry.wins,
    draws: entry.draws,
    losses: entry.losses,
    blownUp: entry.blownUp,
    bombsSurvived: entry.bombsSurvived,
  };
}

/**
 * Build the versioned file object. Every supplied alias is included,
 * including aliases with zero wins, and unknown runtime properties are
 * dropped so the output matches the contract exactly.
 */
export function createLeaderboardFile(
  entries: readonly LedgerEntry[],
  now: Date = new Date(),
): LeaderboardFile {
  return {
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    aliases: entries.map(copyEntry),
  };
}

/** Serialize a ledger to the JSON text written into the download. */
export function serializeLeaderboardFile(
  entries: readonly LedgerEntry[],
  now: Date = new Date(),
): string {
  return JSON.stringify(createLeaderboardFile(entries, now), null, 2);
}

/** The dated download name, `tic-tac-boom-leaderboard-YYYY-MM-DD.json`. */
export function exportFileName(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${DOWNLOAD_PREFIX}${year}-${month}-${day}${DOWNLOAD_SUFFIX}`;
}

function defaultCreateAnchor(): DownloadAnchor | null {
  if (typeof document === "undefined" || document.body === null) {
    return null;
  }
  try {
    const anchor = document.createElement("a");
    anchor.rel = "noopener";
    document.body.append(anchor);
    return anchor;
  } catch {
    return null;
  }
}

function defaultCreateObjectUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}

function defaultRevokeObjectUrl(url: string): void {
  URL.revokeObjectURL(url);
}

function defaultScheduleRevoke(revoke: () => void): void {
  setTimeout(revoke, 0);
}

function safeRevoke(revoke: (url: string) => void, url: string): void {
  try {
    revoke(url);
  } catch {
    // Revoking is best effort; a failure must not turn a download into an error.
  }
}

/**
 * Serialize the ledger and start a browser download. The object URL is revoked
 * only after the click has been dispatched, on the next task by default.
 */
export function downloadLeaderboardFile(
  entries: readonly LedgerEntry[],
  options: LeaderboardDownloadOptions = {},
): LeaderboardDownloadResult {
  const now = options.now ?? new Date();
  const fileName = exportFileName(now);

  let blob: Blob;
  try {
    blob = new Blob([serializeLeaderboardFile(entries, now)], {
      type: "application/json",
    });
  } catch {
    return { ok: false, reason: DOWNLOAD_REASON };
  }

  const createUrl = options.createObjectUrl ?? defaultCreateObjectUrl;
  const revokeUrl = options.revokeObjectUrl ?? defaultRevokeObjectUrl;
  const scheduleRevoke = options.scheduleRevoke ?? defaultScheduleRevoke;

  let url: string;
  try {
    url = createUrl(blob);
  } catch {
    return { ok: false, reason: DOWNLOAD_REASON };
  }
  if (typeof url !== "string" || url.length === 0) {
    return { ok: false, reason: DOWNLOAD_REASON };
  }

  let anchor: DownloadAnchor;
  let removeAfterClick = false;
  if (options.createAnchor !== undefined) {
    try {
      anchor = options.createAnchor();
    } catch {
      safeRevoke(revokeUrl, url);
      return { ok: false, reason: DOWNLOAD_REASON };
    }
  } else {
    const created = defaultCreateAnchor();
    if (created === null) {
      safeRevoke(revokeUrl, url);
      return { ok: false, reason: DOWNLOAD_REASON };
    }
    anchor = created;
    removeAfterClick = true;
  }

  try {
    anchor.href = url;
    anchor.download = fileName;
  } catch {
    safeRevoke(revokeUrl, url);
    return { ok: false, reason: DOWNLOAD_REASON };
  }

  let clicked = true;
  try {
    anchor.click();
  } catch {
    clicked = false;
  }

  if (removeAfterClick && typeof anchor.remove === "function") {
    try {
      anchor.remove();
    } catch {
      // The element is already detached or cannot be removed; ignore.
    }
  }

  const revoke = () => safeRevoke(revokeUrl, url);
  try {
    scheduleRevoke(revoke);
  } catch {
    revoke();
  }

  return clicked
    ? { ok: true, fileName, url }
    : { ok: false, reason: DOWNLOAD_REASON };
}
