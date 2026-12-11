import { useState, type FormEvent } from "react";

import type { Mark as PlayerMark } from "../game/board";
import { Bomb, Mark } from "./Mark";

/** The two remembered alias slots, one per mark. */
export interface AliasSlots {
  X: string;
  O: string;
}

export type GameMode = "classic" | "ultimate";
export type SoloMatchOptions = { humanMark: PlayerMark };
type PlayerSetup = "two-player" | "solo";

export interface StartScreenProps {
  /** Last aliases used in each mark slot, supplied by the caller. */
  rememberedAliases?: AliasSlots | undefined;
  /** Selected mode; omitted callers default to Classic. */
  selectedMode?: GameMode | undefined;
  /** Optional controlled-mode callback for app navigation state. */
  onModeChange?: ((mode: GameMode) => void) | undefined;
  /** Receives trimmed, validated aliases. */
  onStart: (
    aliasX: string,
    aliasO: string,
    mode: GameMode,
    solo?: SoloMatchOptions,
  ) => void;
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
  selectedMode,
  onModeChange,
  onStart,
  onOpenLeaderboard,
}: StartScreenProps) {
  const [aliasX, setAliasX] = useState(rememberedAliases?.X ?? "");
  const [aliasO, setAliasO] = useState(rememberedAliases?.O ?? "");
  const [touched, setTouched] = useState<Touched>({ X: false, O: false });
  const [localMode, setLocalMode] = useState<GameMode>(selectedMode ?? "classic");
  const [playerSetup, setPlayerSetup] = useState<PlayerSetup>("two-player");
  const [soloAlias, setSoloAlias] = useState("");
  const [soloAliasTouched, setSoloAliasTouched] = useState(false);
  const [humanStarts, setHumanStarts] = useState(true);
  const mode = selectedMode ?? localMode;

  const errorX = aliasError(aliasX);
  const errorO = aliasError(aliasO);
  const soloError = aliasError(soloAlias);
  const duplicate = errorX === null && errorO === null && aliasesMatch(aliasX, aliasO);
  const canStart =
    playerSetup === "solo"
      ? soloError === null
      : errorX === null && errorO === null && !duplicate;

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

  function chooseMode(nextMode: GameMode): void {
    if (selectedMode === undefined) {
      setLocalMode(nextMode);
    }
    onModeChange?.(nextMode);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!canStart) {
      return;
    }
    if (playerSetup === "solo") {
      const humanMark: PlayerMark = humanStarts ? "X" : "O";
      const humanAlias = normalizeAlias(soloAlias);
      onStart(
        humanMark === "X" ? humanAlias : "Computer",
        humanMark === "O" ? humanAlias : "Computer",
        mode,
        { humanMark },
      );
      return;
    }
    onStart(normalizeAlias(aliasX), normalizeAlias(aliasO), mode);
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
          Tic-tac-toe with a bomb on every turn. Play a friend or the computer.
        </p>
      </header>

      <form className="start-screen__form" onSubmit={handleSubmit} noValidate>
        <fieldset className="mode-picker">
          <legend className="field__label">Players</legend>
          <label
            className={`mode-picker__option ${playerSetup === "two-player" ? "mode-picker__option--selected" : ""}`}
          >
            <input
              type="radio"
              name="player-setup"
              value="two-player"
              checked={playerSetup === "two-player"}
              onChange={() => setPlayerSetup("two-player")}
            />
            <span>
              <strong>Two players</strong>
              <small>Pass and play</small>
            </span>
          </label>
          <label
            className={`mode-picker__option ${playerSetup === "solo" ? "mode-picker__option--selected" : ""}`}
          >
            <input
              type="radio"
              name="player-setup"
              value="solo"
              checked={playerSetup === "solo"}
              onChange={() => setPlayerSetup("solo")}
            />
            <span>
              <strong>Play solo</strong>
              <small>Challenge the computer</small>
            </span>
          </label>
        </fieldset>

        <fieldset className="mode-picker">
          <legend className="field__label">Game mode</legend>
          <label
            className={`mode-picker__option ${mode === "classic" ? "mode-picker__option--selected" : ""}`}
          >
            <input
              type="radio"
              name="game-mode"
              value="classic"
              checked={mode === "classic"}
              onChange={() => chooseMode("classic")}
            />
            <span>
              <strong>Classic</strong>
              <small>One 3×3 board</small>
            </span>
          </label>
          <label
            className={`mode-picker__option ${mode === "ultimate" ? "mode-picker__option--selected" : ""}`}
          >
            <input
              type="radio"
              name="game-mode"
              value="ultimate"
              checked={mode === "ultimate"}
              onChange={() => chooseMode("ultimate")}
            />
            <span>
              <strong>Ultimate</strong>
              <small>Nine mini-boards, played one at a time</small>
            </span>
          </label>
        </fieldset>

        {playerSetup === "solo" ? (
          <>
            <div className="field">
              <label className="field__label" htmlFor="solo-alias">
                Your alias
              </label>
              <input
                id="solo-alias"
                className="field__input"
                type="text"
                value={soloAlias}
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                aria-invalid={soloAliasTouched && soloError !== null ? true : undefined}
                aria-describedby={
                  soloAliasTouched && soloError !== null ? "solo-alias-error" : undefined
                }
                onChange={(event) => {
                  setSoloAlias(event.target.value);
                  setSoloAliasTouched(true);
                }}
              />
              {soloAliasTouched && soloError !== null ? (
                <p className="field__error" id="solo-alias-error" role="alert">
                  {soloError}
                </p>
              ) : null}
            </div>
            <fieldset className="mode-picker">
              <legend className="field__label">Who starts?</legend>
              <label
                className={`mode-picker__option ${humanStarts ? "mode-picker__option--selected" : ""}`}
              >
                <input
                  type="radio"
                  name="solo-starter"
                  value="human"
                  checked={humanStarts}
                  onChange={() => setHumanStarts(true)}
                />
                <span>
                  <strong>You start as X</strong>
                  <small>Computer plays O</small>
                </span>
              </label>
              <label
                className={`mode-picker__option ${!humanStarts ? "mode-picker__option--selected" : ""}`}
              >
                <input
                  type="radio"
                  name="solo-starter"
                  value="computer"
                  checked={!humanStarts}
                  onChange={() => setHumanStarts(false)}
                />
                <span>
                  <strong>Computer starts as X</strong>
                  <small>You play O</small>
                </span>
              </label>
            </fieldset>
          </>
        ) : (
          <>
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
          </>
        )}

        {playerSetup === "two-player" && showDuplicate ? (
          <p className="form__error" id="alias-duplicate-error" role="alert">
            Use two different aliases.
          </p>
        ) : null}

        <div className="start-screen__actions">
          {playerSetup === "two-player" ? (
            <button className="button button--secondary" type="button" onClick={swapAliases}>
              Swap players
            </button>
          ) : null}
          <button className="button button--primary" type="submit" disabled={!canStart}>
            {playerSetup === "solo" ? "Start solo game" : "Start match"}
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
          {playerSetup === "solo"
            ? "Your alias uses 1–16 letters, digits, spaces, hyphens or underscores."
            : "Aliases use 1–16 letters, digits, spaces, hyphens or underscores and must differ."}
        </p>
      </form>
    </main>
  );
}
