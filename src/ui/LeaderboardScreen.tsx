import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { downloadLeaderboardFile } from "../leaderboard/io";
import { formatPercent, rankEntries } from "../leaderboard/model";
import type { LedgerEntry, LedgerStore } from "../leaderboard/store";
import ImportDialog, { type ImportReplaceResult } from "./ImportDialog";

export interface LeaderboardScreenProps {
  /** The leaderboard reads and writes only through this store API. */
  store: LedgerStore;
  /** Returns to the start screen. */
  onBack: () => void;
}

type Confirmation =
  | { kind: "delete"; name: string }
  | { kind: "reset" };

/**
 * The ranked leaderboard with per-alias deletion and a board reset. Ranking,
 * win-rate formatting and persistence all come from the model and store; this
 * screen only renders rows and orchestrates confirmations.
 */
export default function LeaderboardScreen({ store, onBack }: LeaderboardScreenProps) {
  const [initial] = useState(() => store.load());
  const [entries, setEntries] = useState<readonly LedgerEntry[]>(initial.ledger.entries);
  const [loadNotice] = useState(
    initial.status === "reset" ? initial.reason : null,
  );
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const importTriggerRef = useRef<HTMLButtonElement>(null);

  const rows = rankEntries(entries);

  useEffect(() => {
    if (confirmation !== null) {
      cancelRef.current?.focus();
    }
  }, [confirmation]);

  function handleExport(): void {
    setExportError(null);
    const result = downloadLeaderboardFile(entries);
    if (!result.ok) {
      setExportError(result.reason);
    }
  }

  function replaceFromImport(entries: readonly LedgerEntry[]): ImportReplaceResult {
    const result = store.replaceEntries(entries);
    if (!result.ok) {
      return { ok: false, reason: result.reason };
    }
    setEntries(result.value.entries);
    return { ok: true };
  }

  function closeImport(): void {
    setImportOpen(false);
    importTriggerRef.current?.focus();
  }

  function openConfirmation(next: Confirmation, trigger: HTMLButtonElement): void {
    triggerRef.current = trigger;
    setActionError(null);
    setConfirmation(next);
  }

  function closeConfirmation(): void {
    setConfirmation(null);
    setActionError(null);
    triggerRef.current?.focus();
  }

  function applyConfirmation(): void {
    if (confirmation === null) {
      return;
    }

    const result =
      confirmation.kind === "delete"
        ? store.deleteAlias(confirmation.name)
        : store.resetLedger();

    if (!result.ok) {
      setActionError(result.reason);
      return;
    }

    setEntries(result.value.entries);
    setConfirmation(null);
    setActionError(null);
    // The invoking delete button may have disappeared and the reset button may
    // now be disabled, so focus returns to the screen heading instead.
    headingRef.current?.focus();
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      closeConfirmation();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }

    const focusable = dialogRef.current?.querySelectorAll<HTMLButtonElement>(
      "button:not([disabled])",
    );
    if (!focusable || focusable.length === 0) {
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const deleteTitle = confirmation?.kind === "delete" ? `Delete ${confirmation.name}?` : "";
  const deleteDescription =
    confirmation?.kind === "delete"
      ? `This removes the record for ${confirmation.name}. This cannot be undone.`
      : "";
  const dialogTitle = confirmation?.kind === "delete" ? deleteTitle : "Reset leaderboard?";
  const dialogDescription =
    confirmation?.kind === "delete"
      ? deleteDescription
      : "This removes every record and both remembered names. The mute setting is kept. This cannot be undone.";
  const confirmLabel = confirmation?.kind === "delete" ? "Delete record" : "Reset everything";

  return (
    <main className="screen leaderboard-screen">
      <header className="leaderboard-screen__header">
        <h1 ref={headingRef} tabIndex={-1}>
          Leaderboard
        </h1>
        <button className="button button--secondary" type="button" onClick={onBack}>
          Back
        </button>
      </header>

      {loadNotice === null ? null : (
        <p className="leaderboard__notice" role="status">
          {loadNotice}
        </p>
      )}

      <div className="leaderboard__controls">
        <button className="button button--secondary" type="button" onClick={handleExport}>
          Export
        </button>
        <button
          ref={importTriggerRef}
          className="button button--secondary"
          type="button"
          onClick={() => setImportOpen(true)}
        >
          Import
        </button>
        <button
          className="button button--danger"
          type="button"
          disabled={rows.length === 0}
          onClick={(event) => openConfirmation({ kind: "reset" }, event.currentTarget)}
        >
          Reset leaderboard
        </button>
      </div>

      {exportError === null ? null : (
        <p className="leaderboard__notice" role="alert">
          {exportError}
        </p>
      )}

      {rows.length === 0 ? (
        <section className="leaderboard__empty" aria-labelledby="leaderboard-empty-heading">
          <h2 id="leaderboard-empty-heading">No matches yet</h2>
          <p>No matches have been recorded yet.</p>
          <button className="button button--secondary" type="button" onClick={onBack}>
            Back to game
          </button>
        </section>
      ) : (
        <div className="leaderboard__table-wrap">
          <table className="leaderboard__table">
            <caption className="visually-hidden">Ranked leaderboard records</caption>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Alias</th>
                <th scope="col">Plays</th>
                <th scope="col">Wins</th>
                <th scope="col">Draws</th>
                <th scope="col">Losses</th>
                <th scope="col">Blown up</th>
                <th scope="col">Bombs survived</th>
                <th scope="col">Win rate</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const leader = row.rank === 1;
                return (
                  <tr
                    key={row.name}
                    className={
                      leader
                        ? "leaderboard__row leaderboard__row--leader"
                        : "leaderboard__row"
                    }
                  >
                    <td className="leaderboard__cell leaderboard__cell--rank" data-label="Rank">
                      <span className="leaderboard__rank">#{row.rank}</span>
                      {leader ? (
                        <span
                          className="leaderboard__crown"
                          role="img"
                          aria-label="Leader"
                          title="Leader"
                        >
                          ♛
                        </span>
                      ) : null}
                    </td>
                    <td className="leaderboard__cell leaderboard__cell--alias" data-label="Alias">
                      <span className="leaderboard__alias" title={row.name}>
                        {row.name}
                      </span>
                    </td>
                    <td className="leaderboard__cell leaderboard__cell--number" data-label="Plays">
                      {row.plays}
                    </td>
                    <td className="leaderboard__cell leaderboard__cell--number" data-label="Wins">
                      {row.wins}
                    </td>
                    <td className="leaderboard__cell leaderboard__cell--number" data-label="Draws">
                      {row.draws}
                    </td>
                    <td className="leaderboard__cell leaderboard__cell--number" data-label="Losses">
                      {row.losses}
                    </td>
                    <td
                      className="leaderboard__cell leaderboard__cell--number"
                      data-label="Blown up"
                    >
                      {row.blownUp}
                    </td>
                    <td
                      className="leaderboard__cell leaderboard__cell--number"
                      data-label="Bombs survived"
                    >
                      {row.bombsSurvived}
                    </td>
                    <td
                      className="leaderboard__cell leaderboard__cell--number"
                      data-label="Win rate"
                    >
                      {formatPercent(row.winRate)}
                    </td>
                    <td className="leaderboard__cell leaderboard__cell--actions" data-label="Actions">
                      <button
                        className="button button--secondary leaderboard__delete"
                        type="button"
                        aria-label={`Delete ${row.name}`}
                        onClick={(event) =>
                          openConfirmation({ kind: "delete", name: row.name }, event.currentTarget)
                        }
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {importOpen ? (
        <ImportDialog onReplace={replaceFromImport} onClose={closeImport} />
      ) : null}

      {confirmation === null ? null : (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeConfirmation();
            }
          }}
        >
          <div
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leaderboard-dialog-title"
            aria-describedby="leaderboard-dialog-description"
            onKeyDown={handleDialogKeyDown}
          >
            <h2 id="leaderboard-dialog-title">{dialogTitle}</h2>
            <p id="leaderboard-dialog-description">{dialogDescription}</p>
            {actionError === null ? null : (
              <p className="leaderboard__dialog-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="modal__actions">
              <button
                ref={cancelRef}
                className="button button--secondary"
                type="button"
                onClick={closeConfirmation}
              >
                Cancel
              </button>
              <button className="button button--danger" type="button" onClick={applyConfirmation}>
                {confirmation === null ? "" : confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
