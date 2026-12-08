import { useState, type FormEvent } from "react";

import { Bomb, Mark } from "./Mark";

/** The two remembered alias slots, one per mark. */
export interface AliasSlots {
  X: string;
  O: string;
}

export interface StartScreenProps {
  /** Last aliases used in each mark slot, supplied by the caller. */
  rememberedAliases?: AliasSlots | undefined;
  /** Receives trimmed, validated aliases. */
  onStart: (aliasX: string, aliasO: string) => void;
  /** Opens the leaderboard; omitted only by callers that do not offer it. */
  onOpenLeaderboard?: (() => void) | undefined;
}

export const ALIAS_MAX_LENGTH = 16;

const ALLOWED_ALIAS_CHARACTERS = /^[\p{L}\p{N} _-]+$/u;

/** Trim surrounding whitespace; the stored display spelling is never altered. */
export function normalizeAlias(raw: string): string {
  return raw.trim();
}

/** Character count in code points so emoji-adjacent letters count once. */
function aliasLength(value: string): number {
  return Array.from(value).length;
}

/** A human-readable reason an alias fails GAME-FR-06, or null when valid. */
export function aliasError(raw: string): string | null {
  const value = normalizeAlias(raw);
  if (value.length === 0) {
    return "Enter an alias.";
  }
  if (aliasLength(value) > ALIAS_MAX_LENGTH) {
    return `Use ${ALIAS_MAX_LENGTH} characters or fewer.`;
  }
  if (!ALLOWED_ALIAS_CHARACTERS.test(value)) {
    return "Use only letters, digits, spaces, hyphens and underscores.";
  }
  return null;
}

/** Case-insensitive comparison of two trimmed, non-empty aliases. */
export function aliasesMatch(first: string, second: string): boolean {
  const a = normalizeAlias(first).toLowerCase();
  const b = normalizeAlias(second).toLowerCase();
  return a.length > 0 && a === b;
}

interface Touched {
  X: boolean;
  O: boolean;
}

/**
 * Alias entry for a new match. It owns only form state; remembered aliases
 * arrive as props and are never read from storage here.
 */
export default function StartScreen({
  rememberedAliases,
  onStart,
  onOpenLeaderboard,
}: StartScreenProps) {
  const [aliasX, setAliasX] = useState(rememberedAliases?.X ?? "");
  const [aliasO, setAliasO] = useState(rememberedAliases?.O ?? "");
  const [touched, setTouched] = useState<Touched>({ X: false, O: false });

  const errorX = aliasError(aliasX);
  const errorO = aliasError(aliasO);
  const duplicate = errorX === null && errorO === null && aliasesMatch(aliasX, aliasO);
  const canStart = errorX === null && errorO === null && !duplicate;

  const showErrorX = touched.X && errorX !== null;
  const showErrorO = touched.O && errorO !== null;
  const showDuplicate = duplicate;
  const describedByX = [showErrorX ? "alias-x-error" : null, showDuplicate ? "alias-duplicate-error" : null]
    .filter(Boolean)
    .join(" ");
  const describedByO = [showErrorO ? "alias-o-error" : null, showDuplicate ? "alias-duplicate-error" : null]
    .filter(Boolean)
    .join(" ");

  function editX(value: string): void {
    setAliasX(value);
    setTouched((current) => ({ ...current, X: true }));
  }

  function editO(value: string): void {
    setAliasO(value);
    setTouched((current) => ({ ...current, O: true }));
  }

  function swapAliases(): void {
    setAliasX(aliasO);
    setAliasO(aliasX);
    setTouched({ X: true, O: true });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!canStart) {
      return;
    }
    onStart(normalizeAlias(aliasX), normalizeAlias(aliasO));
  }

  return (
    <main className="screen start-screen">
      <header className="start-screen__header">
        <div className="start-screen__logo" aria-hidden="true">
          <Mark mark="X" className="start-screen__logo-mark" />
          <Bomb className="start-screen__logo-bomb" />
          <Mark mark="O" className="start-screen__logo-mark" />
        </div>
        <h1 className="start-screen__title">Tic Tac Boom</h1>
        <p className="start-screen__tagline">
          Pass-and-play tic-tac-toe with a bomb on every turn.
        </p>
      </header>

      <form className="start-screen__form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="alias-x">
            Player 1 (X)
          </label>
          <input
            id="alias-x"
            className="field__input"
            type="text"
            value={aliasX}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            aria-invalid={showErrorX || showDuplicate ? true : undefined}
            aria-describedby={describedByX || undefined}
            onChange={(event) => editX(event.target.value)}
          />
          {showErrorX ? (
            <p className="field__error" id="alias-x-error" role="alert">
              {errorX}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="alias-o">
            Player 2 (O)
          </label>
          <input
            id="alias-o"
            className="field__input"
            type="text"
            value={aliasO}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            aria-invalid={showErrorO || showDuplicate ? true : undefined}
            aria-describedby={describedByO || undefined}
            onChange={(event) => editO(event.target.value)}
          />
          {showErrorO ? (
            <p className="field__error" id="alias-o-error" role="alert">
              {errorO}
            </p>
          ) : null}
        </div>

        {showDuplicate ? (
          <p className="form__error" id="alias-duplicate-error" role="alert">
            Use two different aliases.
          </p>
        ) : null}

        <div className="start-screen__actions">
          <button className="button button--secondary" type="button" onClick={swapAliases}>
            Swap players
          </button>
          <button className="button button--primary" type="submit" disabled={!canStart}>
            Start match
          </button>
        </div>

        {onOpenLeaderboard === undefined ? null : (
          <button
            className="button button--secondary start-screen__leaderboard"
            type="button"
            onClick={onOpenLeaderboard}
          >
            Leaderboard
          </button>
        )}

        <p className="start-screen__rules">
          Bombs land at the start of a turn after the first move.
        </p>
        <p className="start-screen__hint">
          Aliases use 1–16 letters, digits, spaces, hyphens or underscores and must differ.
        </p>
      </form>
    </main>
  );
}
