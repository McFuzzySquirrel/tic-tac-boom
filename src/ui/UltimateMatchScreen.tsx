import { useEffect, useReducer, useRef, useState, type KeyboardEvent } from "react";

import {
  getSharedAudioEngine,
  readMutedSetting,
  writeMutedSetting,
  type AudioEngine,
} from "../audio/audio";
import { type Board as BoardState, type Mark } from "../game/board";
import type { BombEvent } from "../game/bomb";
import {
  chooseComputerMiniBoard,
  chooseComputerUltimateMove,
} from "../game/computer";
import type { MatchResult } from "../game/match";
import {
  chooseUltimateMiniBoard,
  createUltimateMatch,
  getUltimateMatchResult,
  placeUltimateMark,
  quitUltimateMatch,
  resolveUltimatePendingBomb,
  rollForUltimateTurn,
  type UltimateMatchState,
} from "../game/ultimate-match";
import { createRngFromSeedParam, type Rng } from "../game/rng";
import Board, { useReducedMotion } from "./Board";
import BombSequence, { BOMB_FUSE_MS } from "./BombSequence";
import { Mark as MarkVisual } from "./Mark";
import MuteToggle from "./MuteToggle";
import type { SoloMatchOptions } from "./StartScreen";
import { UltimateBoardOverview } from "./UltimateBoard";
import "../styles/motion.css";

export const DEFAULT_COMPUTER_DELAY_MS = 350;

export interface UltimateMatchScreenProps {
  aliasX: string;
  aliasO: string;
  solo?: SoloMatchOptions | undefined;
  onQuit: () => void;
  onChangePlayers: () => void;
  onOpenLeaderboard?: (() => void) | undefined;
  onMatchFinished?: ((result: MatchResult) => void) | undefined;
  rng?: Rng | undefined;
  audioEngine?: AudioEngine | undefined;
  bombLockMs?: number | undefined;
  /** Test-only delay override for scheduled computer turns. */
  computerDelayMs?: number | undefined;
}

type UltimateMatchAction =
  | { type: "replace"; state: UltimateMatchState }
  | { type: "resolve-bomb" }
  | { type: "rematch" }
  | { type: "quit" };

function matchReducer(
  state: UltimateMatchState,
  action: UltimateMatchAction,
): UltimateMatchState {
  switch (action.type) {
    case "replace":
      return action.state;
    case "resolve-bomb":
      return state.phase === "awaiting-bomb" ? resolveUltimatePendingBomb(state) : state;
    case "rematch":
      return createUltimateMatch({
        aliasX: state.aliasX,
        aliasO: state.aliasO,
        rng: state.rng,
      });
    case "quit":
      return state.phase === "finished" || state.phase === "abandoned"
        ? state
        : quitUltimateMatch(state);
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

function getFocusedBoard(
  match: UltimateMatchState,
): { index: number; board: BoardState } | null {
  const index = match.selectedMiniBoard;
  if (index === null) {
    return null;
  }
  const board = match.board.miniBoards[index];
  if (board === undefined) {
    throw new Error(`Mini-board ${index} is missing.`);
  }
  return { index, board };
}

function bombSentence(
  event: BombEvent,
  miniBoard: number,
  aliasX: string,
  aliasO: string,
): string {
  const square = event.square + 1;
  const board = miniBoard + 1;
  if (event.outcome === "fizzle") {
    return `Bomb fizzled on mini-board ${board}, square ${square}.`;
  }
  const owner = event.mark === "X" ? aliasX : aliasO;
  return `Bomb hit ${owner}'s mark on mini-board ${board}, square ${square}.`;
}

export default function UltimateMatchScreen({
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
}: UltimateMatchScreenProps) {
  const [match, dispatch] = useReducer(matchReducer, undefined, () =>
    createUltimateMatch({ aliasX, aliasO, rng: rng ?? rngFromLocation() }),
  );
  const [quitOpen, setQuitOpen] = useState(false);
  const [boardFocusKey, setBoardFocusKey] = useState(0);
  const [sequenceRun, setSequenceRun] = useState<{ miniBoard: number; event: BombEvent } | null>(
    null,
  );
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
  const notifiedResultRef = useRef<UltimateMatchState | null>(null);
  const pendingBomb = match.phase === "awaiting-bomb" ? match.pendingBomb : null;
  const finished = match.phase === "finished";
  const computerTurn = solo !== undefined && match.activeMark !== solo.humanMark;

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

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

  useEffect(() => {
    if (pendingBomb === null) {
      return;
    }
    setSequenceRun((current) =>
      current !== null && current.event === pendingBomb.event
        ? current
        : { miniBoard: pendingBomb.miniBoard, event: pendingBomb.event },
    );
  }, [pendingBomb]);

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

  useEffect(() => {
    if (match.phase !== "finished" || notifiedResultRef.current === match) {
      return;
    }
    notifiedResultRef.current = match;
    const result = getUltimateMatchResult(match);
    if (result !== null) {
      onMatchFinished?.(result);
      if (result.outcome !== "draw") {
        audioRef.current?.play("fanfare");
      }
    }
  }, [match, onMatchFinished]);

  useEffect(() => {
    if (
      !computerTurn ||
      sequenceRun !== null ||
      (match.phase !== "awaiting-board-choice" && match.phase !== "awaiting-placement")
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (match.phase === "awaiting-board-choice") {
        const miniBoard = chooseComputerMiniBoard(match.board, match.activeMark);
        let next = chooseUltimateMiniBoard(match, miniBoard);
        if (next.phase === "awaiting-roll") {
          next = rollForUltimateTurn(next);
        }
        dispatch({ type: "replace", state: next });
        setBoardFocusKey((key) => key + 1);
        return;
      }

      if (match.selectedMiniBoard === null) {
        return;
      }
      const square = chooseComputerUltimateMove(
        match.board,
        match.selectedMiniBoard,
        match.activeMark,
      );
      let next = placeUltimateMark(match, square);
      if (next.phase === "awaiting-roll") {
        next = rollForUltimateTurn(next);
      }
      dispatch({ type: "replace", state: next });
    }, computerDelayMs ?? DEFAULT_COMPUTER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [
    computerDelayMs,
    computerTurn,
    match,
    sequenceRun,
  ]);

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
  const winnerAlias = match.outcome === "O" ? aliasO : aliasX;
  let status: string;
  if (finished) {
    status =
      match.outcome === "draw"
        ? `It's a draw after ${match.detonations.length} detonations.`
        : `${winnerAlias} wins with ${match.outcome}.`;
  } else if (pendingBomb !== null) {
    status = `${activeAlias} (${match.activeMark}), bomb incoming on mini-board ${
      pendingBomb.miniBoard + 1
    }, square ${pendingBomb.event.square + 1}. The board is locked.`;
  } else if (sequenceRun !== null) {
    status = `${bombSentence(sequenceRun.event, sequenceRun.miniBoard, aliasX, aliasO)} ${
      activeAlias
    } (${match.activeMark}), please wait for the burst to settle.`;
  } else if (computerTurn) {
    status = `Computer (${match.activeMark}) is thinking.`;
  } else if (match.phase === "awaiting-board-choice") {
    status = `${activeAlias} (${match.activeMark}), choose an open mini-board before placing.`;
  } else if (match.phase === "awaiting-placement" && match.selectedMiniBoard !== null) {
    status = `${activeAlias} (${match.activeMark}), your turn on mini-board ${
      match.selectedMiniBoard + 1
    }.`;
  } else {
    status = `${activeAlias} (${match.activeMark}), select an open mini-board.`;
  }

  function handlePlace(square: number): void {
    if (
      computerTurn ||
      match.phase !== "awaiting-placement" ||
      match.selectedMiniBoard === null ||
      sequenceRun !== null
    ) {
      return;
    }
    const engine = audioRef.current;
    engine?.unlock();
    engine?.play("placement");
    let next = placeUltimateMark(match, square);
    if (next.phase === "awaiting-roll") {
      next = rollForUltimateTurn(next);
    }
    dispatch({ type: "replace", state: next });
  }

  function handleChooseMiniBoard(miniBoard: number): void {
    if (computerTurn || match.phase !== "awaiting-board-choice") {
      return;
    }
    let next = chooseUltimateMiniBoard(match, miniBoard);
    if (next.phase === "awaiting-roll") {
      next = rollForUltimateTurn(next);
    }
    dispatch({ type: "replace", state: next });
    setBoardFocusKey((key) => key + 1);
  }

  function handleBombCommit(): void {
    const active = sequenceRun ?? pendingBomb;
    const event = active?.event ?? null;
    const engine = audioRef.current;
    engine?.stop("fuse");
    if (event !== null) {
      engine?.play(event.outcome === "hit" ? "boom" : "fizzle");
    }
    dispatch({ type: "resolve-bomb" });
  }

  function closeQuit(): void {
    setQuitOpen(false);
    quitButtonRef.current?.focus();
  }

  function confirmQuit(): void {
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

    const focusable =
      dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])");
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

  const selectedMiniBoard = match.selectedMiniBoard;
  const focusedBoard = getFocusedBoard(match);
  const boardDisabled =
    computerTurn ||
    match.phase !== "awaiting-placement" ||
    pendingBomb !== null ||
    sequenceRun !== null;
  const bombEvent = sequenceRun?.event ?? pendingBomb?.event ?? null;

  return (
    <main className="screen match-screen ultimate-match-screen">
      <header className="match-screen__header">
        <h1 className="match-screen__title">Tic Tac Boom</h1>
        <p className="ultimate-match-screen__mode">Ultimate mode</p>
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
        <section className="ultimate-board" aria-label="Ultimate game board">
          <UltimateBoardOverview
            state={match.board}
            selectedMiniBoard={selectedMiniBoard}
            canChooseMiniBoard={match.phase === "awaiting-board-choice"}
            disabled={computerTurn || finished || sequenceRun !== null}
            onChooseMiniBoard={handleChooseMiniBoard}
          />
          {focusedBoard === null ? (
            <p className="ultimate-board__prompt">
              Choose an open mini-board to focus it for play.
            </p>
          ) : (
            <section
              className="ultimate-board__focused"
              aria-label={`Mini-board ${focusedBoard.index + 1}`}
            >
              <h2 className="ultimate-board__focused-title">
                Mini-board {focusedBoard.index + 1}
              </h2>
              <BombSequence
                event={bombEvent}
                reducedMotion={reducedMotion}
                fuseMs={bombLockMs ?? BOMB_FUSE_MS}
                onCommit={handleBombCommit}
                onFinish={() => setSequenceRun(null)}
              >
                <Board
                  board={focusedBoard.board}
                  activeMark={match.activeMark}
                  disabled={boardDisabled}
                  onPlace={handlePlace}
                  focusKey={boardFocusKey}
                  ariaLabel={`Mini-board ${focusedBoard.index + 1} placement board`}
                />
              </BombSequence>
            </section>
          )}
        </section>
      </div>

      {finished ? (
        <section className="result" aria-labelledby="result-heading">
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
          <MuteToggle
            muted={muted}
            onToggle={(next) => {
              setMuted(next);
              writeMutedSetting(next);
              audioRef.current?.setMuted(next);
            }}
          />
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
