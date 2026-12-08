import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import type { Board as BoardState, Mark } from "../game/board";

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
}: BoardProps) {
  const [focusIndex, setFocusIndex] = useState(0);
  const squareRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setFocusIndex(0);
    squareRefs.current[0]?.focus();
  }, [focusKey]);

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
      aria-label="Game board"
      aria-disabled={disabled ? true : undefined}
      data-active-mark={activeMark}
      data-disabled={disabled ? "true" : undefined}
    >
      {Array.from({ length: SQUARE_COUNT }, (_, index) => {
        const cell = board[index] ?? null;
        const occupied = cell !== null;
        const squareNumber = index + 1;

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
            aria-label={`Square ${squareNumber}, ${cell ?? "empty"}`}
            aria-disabled={occupied || disabled ? true : undefined}
            data-square={index}
            data-mark={cell ?? ""}
            tabIndex={index === focusIndex ? 0 : -1}
            onClick={() => activate(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <span aria-hidden="true">{cell}</span>
          </button>
        );
      })}
    </div>
  );
}
