import { type Mark } from "../game/board";
import type { UltimateBoardState } from "../game/ultimate-board";
import Board from "./Board";

export interface UltimateBoardProps {
  state: UltimateBoardState;
  activeMark: Mark;
  selectedMiniBoard: number | null;
  canChooseMiniBoard: boolean;
  disabled?: boolean | undefined;
  focusKey?: number | undefined;
  onChooseMiniBoard: (miniBoard: number) => void;
  onPlace: (square: number) => void;
}

export type UltimateBoardOverviewProps = Pick<
  UltimateBoardProps,
  "state" | "selectedMiniBoard" | "canChooseMiniBoard" | "disabled" | "onChooseMiniBoard"
>;

export type UltimatePlaySurfaceProps = Pick<
  UltimateBoardProps,
  "state" | "activeMark" | "selectedMiniBoard" | "disabled" | "focusKey" | "onPlace"
>;

function resultDescription(result: UltimateBoardState["miniBoardResults"][number]): string {
  if (result === null) {
    return "open";
  }
  return result === "draw" ? "closed, draw" : `claimed by ${result}`;
}

export function UltimateBoardOverview({
  state,
  selectedMiniBoard,
  canChooseMiniBoard,
  disabled = false,
  onChooseMiniBoard,
}: UltimateBoardOverviewProps) {
  return (
    <div className="ultimate-board__overview" role="group" aria-label="Mini-board overview">
      {state.miniBoards.map((board, miniBoard) => {
        const result = state.miniBoardResults[miniBoard] ?? null;
        const selected = selectedMiniBoard === miniBoard;
        const unavailable = result !== null || !canChooseMiniBoard || disabled;
        return (
          <button
            key={miniBoard}
            type="button"
            className={[
              "ultimate-board__mini",
              selected ? "ultimate-board__mini--selected" : "",
              result !== null ? "ultimate-board__mini--closed" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-label={`Mini-board ${miniBoard + 1}, ${resultDescription(result)}`}
            aria-pressed={selected}
            disabled={unavailable}
            onClick={() => onChooseMiniBoard(miniBoard)}
          >
            <span className="ultimate-board__mini-number">{miniBoard + 1}</span>
            <span className="ultimate-board__mini-grid" aria-hidden="true">
              {board.map((mark, square) => (
                <span
                  key={square}
                  className={mark === null ? "" : `ultimate-board__mark--${mark.toLowerCase()}`}
                >
                  {mark}
                </span>
              ))}
            </span>
            {result === "draw" ? (
              <span className="ultimate-board__mini-result">Draw</span>
            ) : result === "X" || result === "O" ? (
              <span
                className={`ultimate-board__mini-result ultimate-board__mini-result--${result.toLowerCase()}`}
              >
                {result}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function UltimatePlaySurface({
  state,
  activeMark,
  selectedMiniBoard,
  disabled = false,
  focusKey = 0,
  onPlace,
}: UltimatePlaySurfaceProps) {
  if (selectedMiniBoard === null) {
    return (
      <p className="ultimate-board__prompt">
        Choose an open mini-board to focus it for play.
      </p>
    );
  }

  const selectedBoard = state.miniBoards[selectedMiniBoard];
  if (selectedBoard === undefined) {
    throw new Error(`Mini-board ${selectedMiniBoard} is missing.`);
  }

  return (
    <section className="ultimate-board__focused" aria-label={`Mini-board ${selectedMiniBoard + 1}`}>
      <h2 className="ultimate-board__focused-title">Mini-board {selectedMiniBoard + 1}</h2>
      <Board
        board={selectedBoard}
        activeMark={activeMark}
        disabled={disabled}
        onPlace={onPlace}
        focusKey={focusKey}
        ariaLabel={`Mini-board ${selectedMiniBoard + 1} placement board`}
      />
    </section>
  );
}

export default function UltimateBoard(props: UltimateBoardProps) {
  return (
    <section className="ultimate-board" aria-label="Ultimate game board">
      <UltimateBoardOverview {...props} />
      <UltimatePlaySurface {...props} />
    </section>
  );
}
