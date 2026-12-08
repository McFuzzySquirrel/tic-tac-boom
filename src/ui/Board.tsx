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
}

const COLUMNS = 3;
const SQUARE_COUNT = 9;

/**
 * The 3x3 placement surface.
 *
 * The board is a single tab stop: exactly one square carries `tabIndex=0` and
 * the arrow keys move that roving focus without wrapping past an edge. Enter
 * and Space place on the focused empty square; occupied squares and a locked
 * board ignore both pointer and keyboard placement.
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
}: BoardProps) {
  const [focusIndex, setFocusIndex] = useState(0);
  const squareRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!autoFocus) {
      return;
    }
    setFocusIndex(0);
    squareRefs.current[0]?.focus();
  }, [autoFocus, focusKey]);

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
      className="board"
      role="group"
      aria-label={ariaLabel}
      aria-disabled={disabled ? true : undefined}
      data-active-mark={activeMark}
      data-disabled={disabled ? "true" : undefined}
    >
      {Array.from({ length: SQUARE_COUNT }, (_, index) => {
        const cell = board[index] ?? null;
        const occupied = cell !== null;
        const squareNumber = index + 1;
        const overlay = overlays?.[index];
        const description = cell ?? overlay?.label ?? "empty";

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
            ]
              .filter(Boolean)
              .join(" ")}
            aria-label={`Square ${squareNumber}, ${description}`}
            aria-disabled={occupied || disabled ? true : undefined}
            data-square={index}
            data-mark={cell ?? ""}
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
