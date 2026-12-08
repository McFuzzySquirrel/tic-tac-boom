import type { Board as BoardState } from "../game/board";
import Board, { type BoardOverlay } from "./Board";
import { Bomb, FizzlePuff } from "./Mark";

/**
 * A filled board used for visual review of the cartoon language: X and O
 * marks, a bomb mid-fuse and a fizzle puff. It is static; no gameplay state,
 * timer or audio is involved.
 */
const PREVIEW_BOARD: BoardState = ["X", "O", "X", "O", null, null, "O", "X", "O"];

const PREVIEW_OVERLAYS: Readonly<Partial<Record<number, BoardOverlay>>> = {
  4: { label: "bomb mid-fuse", content: <Bomb /> },
  5: { label: "fizzle puff", content: <FizzlePuff /> },
};

export default function BoardPreview() {
  return (
    <main className="screen board-preview" data-preview="board">
      <header className="board-preview__header">
        <p className="board-preview__eyebrow">Development preview</p>
        <h1>Board preview</h1>
        <p className="board-preview__intro">
          Static cartoon states for visual review: chunky X and O, a bomb with a
          sparking fuse, and a fizzle puff. No animation, audio or game logic.
        </p>
      </header>

      <section className="board-preview__stage" aria-label="Board visual states">
        <Board
          board={PREVIEW_BOARD}
          activeMark="O"
          disabled
          autoFocus={false}
          onPlace={() => undefined}
          ariaLabel="Board preview sample"
          overlays={PREVIEW_OVERLAYS}
        />
      </section>

      <section className="board-preview__notes" aria-labelledby="board-preview-notes-heading">
        <h2 id="board-preview-notes-heading">What to check</h2>
        <ul>
          <li>The X and O use the same heavy outline and hand-drawn lean.</li>
          <li>The bomb is round with a highlighted rim and a sparking fuse.</li>
          <li>The fizzle shows a grey puff and the word FIZZLE.</li>
        </ul>
        <p className="board-preview__route">Reachable only at ?preview=board in a development build.</p>
      </section>
    </main>
  );
}
