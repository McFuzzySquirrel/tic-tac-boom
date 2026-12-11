import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import {
  getSharedAudioEngine,
  readMutedSetting,
  writeMutedSetting,
  type AudioEngine,
} from "../audio/audio";
import { WINNING_LINES, canPlace, type Mark } from "../game/board";
import type { BombEvent } from "../game/bomb";
import { chooseComputerMove } from "../game/computer";
import {
  type MatchResult,
  type MatchState,
  createMatch,
  getMatchResult,
  placeMark,
  quitMatch,
  resolvePendingBomb,
  rollForTurn,
} from "../game/match";
import { createRngFromSeedParam, type Rng } from "../game/rng";
import Board, { useReducedMotion } from "./Board";
import BombSequence, { BOMB_FUSE_MS } from "./BombSequence";
import { Mark as MarkVisual } from "./Mark";
import MuteToggle from "./MuteToggle";
import type { SoloMatchOptions } from "./StartScreen";
import "../styles/motion.css";

/**
 * The designed fuse length, exported for test harnesses. Production leaves the
 * MatchScreen override unset so BombSequence can shorten the fuse to 250ms
 * under reduced motion.
 */
export const DEFAULT_BOMB_LOCK_MS = BOMB_FUSE_MS;
export const DEFAULT_COMPUTER_DELAY_MS = 350;

export interface MatchScreenProps {
  aliasX: string;
  aliasO: string;
  solo?: SoloMatchOptions | undefined;
  /** Leave the match without a result; the caller returns to the start screen. */
  onQuit: () => void;
  /** Return to the start screen with the current aliases prefilled. */
  onChangePlayers: () => void;
  /** Opens the leaderboard from the end screen only; never during a match. */
  onOpenLeaderboard?: (() => void) | undefined;
  /** Called once when a win or draw finishes the match. */
  onMatchFinished?: ((result: MatchResult) => void) | undefined;
  /** Injected in tests; production reads ?seed= from the URL. */
  rng?: Rng | undefined;
  /** Injected in tests; production uses the shared synthesized engine. */
  audioEngine?: AudioEngine | undefined;
  /** Test-only delay override for scheduled computer turns. */
  computerDelayMs?: number | undefined;
  /**
   * Test-only fuse override. Production leaves this unset so the sequence uses
   * 900ms, or 250ms when reduced motion is requested.
   */
  bombLockMs?: number | undefined;
}

type MatchAction =
  | { type: "place"; square: number }
  | { type: "resolve-bomb" }
  | { type: "rematch" }
  | { type: "quit" };

function matchReducer(state: MatchState, action: MatchAction): MatchState {
  switch (action.type) {
    case "place": {
      if (state.phase !== "awaiting-placement" || !canPlace(state.board, action.square)) {
        return state;
      }
      let next = placeMark(state, action.square);
      // The bomb for the next player's turn is rolled immediately. When it
      // detonates the match waits in `awaiting-bomb` until the timer commits it.
      if (next.phase === "awaiting-roll") {
        next = rollForTurn(next);
      }
      return next;
    }
    case "resolve-bomb":
      return state.phase === "awaiting-bomb" ? resolvePendingBomb(state) : state;
    case "rematch":
      return createMatch({
        aliasX: state.aliasX,
        aliasO: state.aliasO,
        rng: state.rng,
      });
    case "quit":
      return state.phase === "finished" || state.phase === "abandoned" ? state : quitMatch(state);
    default:
      return state;
  }
}

function rngFromLocation(): Rng {
  if (typeof window === "undefined") {
    return createRngFromSeedParam(null);
  }
  return createRngFromSeedParam(new URLSearchParams(window.location.search).get("seed"));
}

/** The engine's winning line, located for presentation only. */
function findWinningLine(
  board: MatchState["board"],
  mark: Mark,
): readonly [number, number, number] | undefined {
  return WINNING_LINES.find(
    ([a, b, c]) => board[a] === mark && board[b] === mark && board[c] === mark,
  );
}

function bombSentence(event: BombEvent, aliasX: string, aliasO: string): string {
  const square = event.square + 1;
  if (event.outcome === "fizzle") {
    return `Bomb fizzled on square ${square}.`;
  }
  const owner = event.mark === "X" ? aliasX : aliasO;
  return `Bomb hit ${owner}'s mark on square ${square}.`;
}

/**
 * The live match. It renders the engine state and dispatches actions; it never
 * computes board, bomb or turn rules itself. All navigation is delegated to the
 * caller through props.
 */
export default function MatchScreen({
  aliasX,
  aliasO,
  solo,
  onQuit,
  onChangePlayers,
  onOpenLeaderboard,
  onMatchFinished,
  rng,
  audioEngine,
  bombLockMs,
  computerDelayMs,
}: MatchScreenProps) {
  const [match, dispatch] = useReducer(matchReducer, undefined, () =>
    createMatch({ aliasX, aliasO, rng: rng ?? rngFromLocation() }),
  );
  const [quitOpen, setQuitOpen] = useState(false);
  const [boardFocusKey, setBoardFocusKey] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const [sequenceRun, setSequenceRun] = useState<{ event: BombEvent } | null>(null);
  const [muted, setMuted] = useState(() => readMutedSetting());
  const reducedMotion = useReducedMotion();

  const audioRef = useRef<AudioEngine | null>(null);
  if (audioRef.current === null) {
    audioRef.current = audioEngine ?? getSharedAudioEngine();
  }

  const playedFuseRef = useRef<BombEvent | null>(null);
  const quitButtonRef = useRef<HTMLButtonElement>(null);
  const keepPlayingRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLElement>(null);
  const notifiedResultRef = useRef<MatchState | null>(null);

  const pendingBomb = match.phase === "awaiting-bomb" ? match.pendingBomb : null;
  const finished = match.phase === "finished";
  const computerTurn = solo !== undefined && match.activeMark !== solo.humanMark;
  const winningLine =
    match.outcome === "X" || match.outcome === "O"
      ? findWinningLine(match.board, match.outcome)
      : undefined;

  // Start the banner celebration only for a real win with motion allowed.
  // Rematches, draws and reduced motion all clear it.
  useEffect(() => {
    setCelebrating(
      match.phase === "finished" &&
        (match.outcome === "X" || match.outcome === "O") &&
        !reducedMotion,
    );
  }, [match.phase, match.outcome, reducedMotion]);

  // The celebration class is transient; a native animationend listener clears
  // it without tying any gameplay step to CSS.
  useEffect(() => {
    if (!celebrating) {
      return;
    }
    const node = resultRef.current;
    if (!node) {
      return;
    }
    const handleAnimationEnd = (event: Event): void => {
      const animationName = (event as AnimationEvent).animationName;
      if (animationName && animationName !== "result-celebrate") {
        return;
      }
      setCelebrating(false);
    };
    node.addEventListener("animationend", handleAnimationEnd);
    return () => node.removeEventListener("animationend", handleAnimationEnd);
  }, [celebrating]);

  // Apply the persisted mute choice before any sequence effect can schedule a
  // cue, including on the very first render of a match.
  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  // Create or resume the AudioContext only from a real gesture. The listener
  // runs in the capture phase so the placement click itself is already audio
  // unlocked when it schedules the blip.
  useEffect(() => {
    const engine = audioRef.current;
    if (engine === null) {
      return;
    }
    const unlock = (): void => {
      engine.unlock();
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, []);

  // Hold the engine's pending event in a run that outlives the commit: the
  // burst must keep the board locked after `resolvePendingBomb` clears it.
  useEffect(() => {
    if (pendingBomb === null) {
      return;
    }
    setSequenceRun((current) =>
      current !== null && current.event === pendingBomb ? current : { event: pendingBomb },
    );
  }, [pendingBomb]);

  // The fuse cue fires once when the sequence starts and stops with it, so
  // muting mid-fuse and quitting both silence it immediately.
  useEffect(() => {
    const engine = audioRef.current;
    if (sequenceRun === null) {
      engine?.stop("fuse");
      return () => engine?.stop("fuse");
    }
    if (playedFuseRef.current !== sequenceRun.event) {
      playedFuseRef.current = sequenceRun.event;
      engine?.play("fuse");
    }
    return () => engine?.stop("fuse");
  }, [sequenceRun]);

  function finishBombSequence(): void {
    setSequenceRun(null);
  }

  // Hand a finished match to the caller exactly once.
  useEffect(() => {
    if (match.phase !== "finished" || notifiedResultRef.current === match) {
      return;
    }
    notifiedResultRef.current = match;
    const result = getMatchResult(match);
    if (result !== null) {
      onMatchFinished?.(result);
      // The win has a visible banner above; the fanfare is its audible twin.
      if (result.outcome !== "draw") {
        audioRef.current?.play("fanfare");
      }
    }
  }, [match, onMatchFinished]);

  useEffect(() => {
    if (
      !computerTurn ||
      match.phase !== "awaiting-placement" ||
      sequenceRun !== null
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      dispatch({ type: "place", square: chooseComputerMove(match.board, match.activeMark) });
    }, computerDelayMs ?? DEFAULT_COMPUTER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [
    computerDelayMs,
    computerTurn,
    match.activeMark,
    match.board,
    match.phase,
    sequenceRun,
  ]);

  // Move focus to the result when the match ends so keyboard play continues
  // from the end screen rather than an inert board.
  useEffect(() => {
    if (finished) {
      resultHeadingRef.current?.focus();
    }
  }, [finished]);

  useEffect(() => {
    if (quitOpen) {
      keepPlayingRef.current?.focus();
    }
  }, [quitOpen]);

  const players: ReadonlyArray<{ mark: Mark; alias: string }> = [
    { mark: "X", alias: aliasX },
    { mark: "O", alias: aliasO },
  ];
  const activeAlias = match.activeMark === "X" ? aliasX : aliasO;
  const lastDetonation =
    match.detonations.length > 0 ? match.detonations[match.detonations.length - 1] : undefined;
  const winnerAlias = match.outcome === "O" ? aliasO : aliasX;

  let status: string;
  if (finished) {
    status =
      match.outcome === "draw"
        ? `It's a draw after ${match.detonations.length} detonations.`
        : `${winnerAlias} wins with ${match.outcome}.`;
  } else if (pendingBomb !== null) {
    status = `${activeAlias} (${match.activeMark}), bomb incoming on square ${
      pendingBomb.square + 1
    }. The board is locked.`;
  } else if (sequenceRun !== null) {
    status = `${bombSentence(sequenceRun.event, aliasX, aliasO)} ${activeAlias} (${
      match.activeMark
    }), please wait for the burst to settle.`;
  } else if (computerTurn) {
    status = `Computer (${match.activeMark}) is thinking.`;
  } else {
    const bombPrefix =
      lastDetonation === undefined
        ? ""
        : `${bombSentence(lastDetonation, aliasX, aliasO)} `;
    status = `${bombPrefix}${activeAlias} (${match.activeMark}), your turn.`;
  }

  function handlePlace(square: number): void {
    if (
      computerTurn ||
      match.phase !== "awaiting-placement" ||
      !canPlace(match.board, square)
    ) {
      return;
    }
    // The click/keypress is a gesture: unlock here so the blip is audible.
    const engine = audioRef.current;
    engine?.unlock();
    engine?.play("placement");
    dispatch({ type: "place", square });
  }

  function handleBombCommit(): void {
    const event = sequenceRun === null ? pendingBomb : sequenceRun.event;
    const engine = audioRef.current;
    engine?.stop("fuse");
    if (event !== null) {
      engine?.play(event.outcome === "hit" ? "boom" : "fizzle");
    }
    dispatch({ type: "resolve-bomb" });
  }

  function handleMuteToggle(next: boolean): void {
    setMuted(next);
    writeMutedSetting(next);
    // Stop a sounding fuse now rather than waiting for the next cue.
    audioRef.current?.setMuted(next);
  }

  function closeQuit(): void {
    setQuitOpen(false);
    quitButtonRef.current?.focus();
  }

  function confirmQuit(): void {
    // Cancelling the run unmounts the sequence's timers before any commit.
    setSequenceRun(null);
    dispatch({ type: "quit" });
    onQuit();
  }

  function startRematch(): void {
    setSequenceRun(null);
    dispatch({ type: "rematch" });
    setBoardFocusKey((key) => key + 1);
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      closeQuit();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }

    const focusable = dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])");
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
    <main className="screen match-screen">
      <header className="match-screen__header">
        <h1 className="match-screen__title">Tic Tac Boom</h1>
        <ul className="players" aria-label="Players">
          {players.map(({ mark, alias }) => {
            const isActive = !finished && match.activeMark === mark;
            return (
              <li
                key={mark}
                className={isActive ? "player player--active" : "player"}
                aria-current={isActive ? "true" : undefined}
              >
                <span className="player__mark" aria-hidden="true">
                  <MarkVisual mark={mark} />
                </span>
                <span className="player__alias">{alias}</span>
                <span className="player__mark-name">({mark})</span>
                {isActive ? <span className="player__turn">Playing</span> : null}
              </li>
            );
          })}
        </ul>
        <p className="match-screen__status" role="status" aria-live="polite" aria-atomic="true">
          {status}
        </p>
      </header>

      <div className="match-screen__board">
        <BombSequence
          event={sequenceRun?.event ?? null}
          reducedMotion={reducedMotion}
          fuseMs={bombLockMs}
          onCommit={handleBombCommit}
          onFinish={finishBombSequence}
        >
          <Board
            board={match.board}
            activeMark={match.activeMark}
            disabled={computerTurn || pendingBomb !== null || sequenceRun !== null || finished}
            onPlace={handlePlace}
            focusKey={boardFocusKey}
            winningLine={winningLine}
          />
        </BombSequence>
      </div>

      {finished ? (
        <section
          ref={resultRef}
          className={celebrating ? "result result--celebrating" : "result"}
          aria-labelledby="result-heading"
        >
          <h2 id="result-heading" ref={resultHeadingRef} tabIndex={-1}>
            {match.outcome === "draw" ? "It's a draw!" : `${winnerAlias} wins!`}
          </h2>
          <p className="result__detonations">Detonations: {match.detonations.length}</p>
          <p className="result__score">
            {aliasX} (X) vs {aliasO} (O)
          </p>
          <div className="result__actions">
            <button className="button button--primary" type="button" onClick={startRematch}>
              Rematch
            </button>
            {onOpenLeaderboard === undefined ? null : (
              <button className="button button--secondary" type="button" onClick={onOpenLeaderboard}>
                Leaderboard
              </button>
            )}
            <button className="button button--secondary" type="button" onClick={onChangePlayers}>
              Change players
            </button>
          </div>
        </section>
      ) : (
        <div className="match-screen__controls">
          <button
            ref={quitButtonRef}
            className="button button--secondary"
            type="button"
            onClick={() => setQuitOpen(true)}
          >
            Quit match
          </button>
          <MuteToggle muted={muted} onToggle={handleMuteToggle} />
        </div>
      )}

      {quitOpen && !finished ? (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeQuit();
            }
          }}
        >
          <div
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quit-title"
            aria-describedby="quit-description"
            onKeyDown={handleDialogKeyDown}
          >
            <h2 id="quit-title">Quit this match?</h2>
            <p id="quit-description">It won&apos;t be recorded.</p>
            <div className="modal__actions">
              <button
                ref={keepPlayingRef}
                className="button button--secondary"
                type="button"
                onClick={closeQuit}
              >
                Keep playing
              </button>
              <button className="button button--danger" type="button" onClick={confirmQuit}>
                Quit
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
