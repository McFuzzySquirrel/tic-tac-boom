import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";

import { parseLeaderboardFile } from "../leaderboard/io";
import { totalPlays } from "../leaderboard/model";
import type { LedgerEntry } from "../leaderboard/store";

/** The outcome of handing a previewed board to the store for replacement. */
export type ImportReplaceResult = { ok: true } | { ok: false; reason: string };

export interface ImportDialogProps {
  /**
   * Replace the stored ledger with the previewed entries. The screen owns the
   * store call, so this dialog never writes and never parses stored data.
   */
  onReplace: (entries: readonly LedgerEntry[]) => ImportReplaceResult;
  /** Close the dialog; the screen returns focus to the Import control. */
  onClose: () => void;
}

type ImportState =
  | { status: "idle" }
  | { status: "reading" }
  | { status: "invalid"; reason: string }
  | { status: "preview"; entries: LedgerEntry[]; count: number; plays: number };

/**
 * File-import preview dialog. The codec validates the chosen file first; this
 * component only renders the outcome, asks for confirmation and hands the
 * validated entries to the screen. Nothing is written until Replace board is
 * pressed, and an invalid file leaves the stored board untouched.
 */
export default function ImportDialog({ onReplace, onClose }: ImportDialogProps) {
  const [state, setState] = useState<ImportState>({ status: "idle" });
  const [actionError, setActionError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const requestRef = useRef(0);

  // Focus starts on the file input so the dialog can be used from the
  // keyboard immediately; the preview moves focus to Cancel, never Replace.
  useEffect(() => {
    inputRef.current?.focus();
    return () => {
      requestRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (state.status === "preview" || state.status === "invalid") {
      cancelRef.current?.focus();
    }
  }, [state.status]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0] ?? null;
    // Reset immediately so choosing the same file again fires another change.
    input.value = "";
    if (file === null) {
      return;
    }

    const request = requestRef.current + 1;
    requestRef.current = request;
    setActionError(null);
    setState({ status: "reading" });

    const result = await parseLeaderboardFile(file);
    if (requestRef.current !== request) {
      return;
    }

    if (!result.ok) {
      setState({ status: "invalid", reason: result.reason });
      return;
    }

    setState({
      status: "preview",
      entries: result.entries,
      count: result.entries.length,
      plays: totalPlays(result.entries),
    });
  }

  function handleReplace(): void {
    if (state.status !== "preview") {
      return;
    }

    const result = onReplace(state.entries);
    if (!result.ok) {
      setActionError(result.reason);
      return;
    }
    onClose();
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }

    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled])",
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

  return (
    <div
      className="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="modal import-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-dialog-title"
        aria-describedby="import-dialog-description"
        onKeyDown={handleDialogKeyDown}
      >
        <h2 id="import-dialog-title">Import leaderboard</h2>
        <p id="import-dialog-description">
          Choose a leaderboard file to preview before replacing the current board.
        </p>

        <div className="import-dialog__field">
          <label className="field__label" htmlFor="import-dialog-file">
            Leaderboard file
          </label>
          <input
            ref={inputRef}
            id="import-dialog-file"
            className="import-dialog__file"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
          />
        </div>

        {state.status === "reading" ? (
          <p className="import-dialog__status" role="status">
            Checking the file…
          </p>
        ) : null}

        {state.status === "invalid" ? (
          <p className="import-dialog__error" role="alert">
            {state.reason}
          </p>
        ) : null}

        {state.status === "preview" ? (
          <p className="import-dialog__preview">
            {`Replace the current board with ${state.count} aliases and ${state.plays} recorded plays?`}
          </p>
        ) : null}

        {actionError === null ? null : (
          <p className="import-dialog__error" role="alert">
            {actionError}
          </p>
        )}

        <div className="modal__actions">
          <button
            ref={cancelRef}
            className="button button--secondary"
            type="button"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="button button--danger"
            type="button"
            disabled={state.status !== "preview"}
            onClick={handleReplace}
          >
            Replace board
          </button>
        </div>
      </div>
    </div>
  );
}
