import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import type { Board as BoardState, Mark } from "../game/board";
import { Mark as MarkVisual } from "./Mark";

/** Static decoration layered on one square, used by the development preview. */
export interface BoardOverlay {
  content: ReactNode;
  /** Spoken description used when the square itself is empty. */
  label?: string | undefined;
}

export interface BoardProps {
  board: BoardState;
  activeMark: Mark;
  disabled?: boolean;
  onPlace: (square: number) => void;
  /**
   * Increment to move roving focus back to the first square, for example after
   * a rematch starts a fresh board. The initial render also focuses the board
   * so keyboard play can begin immediately.
   */
  focusKey?: number;
  /** Focus the first square on mount. Defaults to true for live play. */
  autoFocus?: boolean | undefined;
  /** Accessible name for the board group. Defaults to "Game board". */
  ariaLabel?: string | undefined;
  /**
   * Optional static visuals keyed by square index. Gameplay never supplies
   * these; the development board preview uses them to show a bomb and a puff
   * without teaching the board component about bombs.
   */
  overlays?: Readonly<Partial<Record<number, BoardOverlay>>> | undefined;
  /**
   * The three squares of the winning line, in the order they should light up.
   * The caller derives this from the engine outcome; the board only styles it.
   */
  winningLine?: readonly number[] | undefined;
}

const COLUMNS = 3;
const SQUARE_COUNT = 9;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function mediaQueryMatches(query: string): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(query).matches;
}

/**
 * Track `prefers-reduced-motion` for the lifetime of the component.
 *
 * The preference is read again on every change event, so switching the OS or
 * browser setting applies without a reload. Environments without matchMedia
 * are treated as full motion.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => mediaQueryMatches(REDUCED_MOTION_QUERY));

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    setReduced(query.matches);

    const handleChange = (event: MediaQueryListEvent): void => {
      setReduced(event.matches);
    };

    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", handleChange);
      return () => query.removeEventListener("change", handleChange);
    }

    // Older Safari exposes only the deprecated listener methods.
    query.addListener(handleChange);
    return () => query.removeListener(handleChange);
  }, []);

  return reduced;
}

/**
 * The 3x3 placement surface.
 *
 * The board is a single tab stop: exactly one square carries `tabIndex=0` and
 * the arrow keys move that roving focus without wrapping past an edge. Enter
 * and Space place on the focused empty square; occupied squares and a locked
 * board ignore both pointer and keyboard placement.
 *
 * Motion is presentational only: a newly filled square gets the 200ms squash
 * class until its animation ends, and winning squares keep a static highlight.
 * Neither class changes what the engine records or blocks the next input.
 * `data-motion` exposes the current preference as `full` or `reduced`.
 */
export default function Board({
  board,
  activeMark,
  disabled = false,
  onPlace,
  focusKey = 0,
  autoFocus = true,
  ariaLabel = "Game board",
  overlays,
  winningLine,
}: BoardProps) {
  const [focusIndex, setFocusIndex] = useState(0);
  const squareRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [placedSquare, setPlacedSquare] = useState<number | null>(null);
  const previousBoardRef = useRef<BoardState | null>(null);

  useEffect(() => {
    if (!autoFocus) {
      return;
    }
    setFocusIndex(0);
    squareRefs.current[0]?.focus();
  }, [autoFocus, focusKey]);

  // Compare consecutive boards so only a genuinely new mark animates. Removed
  // marks, fizzles and rematches clear the transient placement class.
  useEffect(() => {
    const previous = previousBoardRef.current;
    previousBoardRef.current = board;

    if (previous === null || reducedMotion) {
      setPlacedSquare(null);
      return;
    }

    let nextPlaced: number | null = null;
    for (let index = 0; index < board.length; index += 1) {
      if ((board[index] ?? null) !== null && (previous[index] ?? null) === null) {
        nextPlaced = index;
        break;
      }
    }
    setPlacedSquare(nextPlaced);
  }, [board, reducedMotion]);

  // Listen for the native animationend directly: cleanup must work even in
  // environments whose event system does not map AnimationEvent. CSS never
  // decides gameplay; this event only removes the transient squash class.
  useEffect(() => {
    if (placedSquare === null) {
      return;
    }

    const square = boardRef.current?.querySelector<HTMLButtonElement>(
      `[data-square="${placedSquare}"]`,
    );
    if (!square) {
      return;
    }

    const handleAnimationEnd = (event: Event): void => {
      const animationName = (event as AnimationEvent).animationName;
      if (animationName && animationName !== "board-place") {
        return;
      }
      setPlacedSquare(null);
    };

    square.addEventListener("animationend", handleAnimationEnd);
    return () => square.removeEventListener("animationend", handleAnimationEnd);
  }, [placedSquare]);

  function moveFocus(index: number): void {
    setFocusIndex(index);
    squareRefs.current[index]?.focus();
  }

  function activate(index: number): void {
    if (disabled) {
      return;
    }
    if ((board[index] ?? null) !== null) {
      return;
    }

    if (focusIndex !== index) {
      setFocusIndex(index);
    }
    // Keep focus on the board after the mark lands.
    squareRefs.current[index]?.focus();
    onPlace(index);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    let next: number | null = null;

    switch (event.key) {
      case "ArrowLeft":
        next = column > 0 ? index - 1 : null;
        break;
      case "ArrowRight":
        next = column < COLUMNS - 1 ? index + 1 : null;
        break;
      case "ArrowUp":
        next = row > 0 ? index - COLUMNS : null;
        break;
      case "ArrowDown":
        next = row < 2 ? index + COLUMNS : null;
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        activate(index);
        return;
      default:
        return;
    }

    if (next !== null) {
      event.preventDefault();
      moveFocus(next);
    }
  }

  return (
    <div
      ref={boardRef}
      className="board"
      role="group"
      aria-label={ariaLabel}
      aria-disabled={disabled ? true : undefined}
      data-active-mark={activeMark}
      data-disabled={disabled ? "true" : undefined}
      data-motion={reducedMotion ? "reduced" : "full"}
    >
      {Array.from({ length: SQUARE_COUNT }, (_, index) => {
        const cell = board[index] ?? null;
        const occupied = cell !== null;
        const squareNumber = index + 1;
        const overlay = overlays?.[index];
        const description = cell ?? overlay?.label ?? "empty";
        const winOrder = winningLine?.indexOf(index) ?? -1;
        const isWinner = winOrder >= 0;
        const isPlacing = placedSquare === index && !reducedMotion;

        return (
          <button
            key={index}
            ref={(node) => {
              squareRefs.current[index] = node;
            }}
            type="button"
            className={[
              "board__square",
              occupied ? "board__square--filled" : "board__square--empty",
              disabled ? "board__square--locked" : "",
              isPlacing ? "board__square--placing" : "",
              isWinner ? "board__square--win" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-label={`Square ${squareNumber}, ${description}`}
            aria-disabled={occupied || disabled ? true : undefined}
            data-square={index}
            data-mark={cell ?? ""}
            data-win-order={isWinner ? winOrder : undefined}
            tabIndex={index === focusIndex ? 0 : -1}
            onClick={() => activate(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {cell === null ? null : <MarkVisual mark={cell} />}
            {overlay === undefined ? null : (
              <span className="board__overlay" aria-hidden="true">
                {overlay.content}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
