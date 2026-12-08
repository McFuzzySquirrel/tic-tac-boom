import type { Mark as MarkValue } from "../game/board";

export interface MarkProps {
  mark: MarkValue;
  className?: string | undefined;
}

export interface MarkVisualProps {
  className?: string | undefined;
}

function joinClasses(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/**
 * A chunky, hand-drawn X or O.
 *
 * The SVG is decorative: every surface that renders it already carries the
 * mark in text (a square's accessible name, a player label or a cell label).
 * Colour comes from the theme through `currentColor`; no palette value is
 * embedded in the component.
 */
export function Mark({ mark, className }: MarkProps) {
  const variant = mark === "X" ? "mark--x" : "mark--o";
  return (
    <svg
      className={joinClasses("mark", variant, className)}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      data-mark-symbol={mark}
    >
      {mark === "X" ? (
        <g className="mark__group">
          <path className="mark__outline" d="M27 27 L73 73 M73 27 L27 73" />
          <path className="mark__stroke" d="M27 27 L73 73 M73 27 L27 73" />
        </g>
      ) : (
        <g className="mark__group">
          <circle className="mark__outline" cx="50" cy="50" r="29" />
          <circle className="mark__stroke" cx="50" cy="50" r="29" />
        </g>
      )}
    </svg>
  );
}

/**
 * A round cartoon bomb with a sparking fuse, drawn entirely as inline SVG.
 * It is static by design in this task; the fuse sequence is layered on later.
 */
export function Bomb({ className }: MarkVisualProps) {
  return (
    <svg
      className={joinClasses("bomb", className)}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      data-bomb="mid-fuse"
    >
      <path className="bomb__fuse" d="M66 32 C78 24 70 13 86 8" />
      <path className="bomb__fuse-highlight" d="M66 32 C78 24 70 13 86 8" />
      <g className="bomb__spark" transform="translate(86 8)">
        <path
          className="bomb__spark-ray"
          d="M0 -14 L3 -4 L13 0 L3 4 L0 14 L-3 4 L-13 0 L-3 -4 Z"
        />
        <circle className="bomb__spark-core" cx="0" cy="0" r="4" />
      </g>
      <rect
        className="bomb__cap"
        x="56"
        y="24"
        width="18"
        height="13"
        rx="4"
        transform="rotate(14 65 30)"
      />
      <circle className="bomb__body" cx="47" cy="60" r="29" />
      <circle className="bomb__rim" cx="47" cy="60" r="22" />
      <circle className="bomb__shine" cx="36" cy="48" r="8" />
    </svg>
  );
}

/**
 * The visible half of a fizzle: a small grey puff plus the FIZZLE word, so the
 * outcome never depends on sound alone.
 */
export function FizzlePuff({ className }: MarkVisualProps) {
  return (
    <span className={joinClasses("fizzle", className)} data-fizzle="puff">
      <svg
        className="fizzle__puff"
        viewBox="0 0 100 100"
        aria-hidden="true"
        focusable="false"
      >
        <circle className="fizzle__cloud fizzle__cloud--back" cx="33" cy="54" r="18" />
        <circle className="fizzle__cloud" cx="51" cy="45" r="23" />
        <circle className="fizzle__cloud fizzle__cloud--front" cx="70" cy="57" r="16" />
        <circle className="fizzle__cloud fizzle__cloud--low" cx="47" cy="64" r="16" />
        <circle className="fizzle__dot" cx="24" cy="30" r="3" />
        <circle className="fizzle__dot" cx="78" cy="31" r="4" />
        <circle className="fizzle__dot" cx="83" cy="66" r="2.5" />
      </svg>
      <span className="fizzle__label">FIZZLE</span>
    </span>
  );
}

/**
 * The leader crown. The SVG carries the accessible name "Leader" so rank is
 * never conveyed by the highlight colour alone.
 */
export function Crown({ className }: MarkVisualProps) {
  return (
    <svg
      className={joinClasses("crown", className)}
      viewBox="0 0 64 48"
      role="img"
      aria-label="Leader"
      focusable="false"
    >
      <path
        className="crown__shape"
        d="M7 39 L4 12 L19 23 L32 6 L45 23 L60 12 L57 39 Z"
      />
      <rect className="crown__band" x="7" y="38" width="50" height="7" rx="3.5" />
      <circle className="crown__jewel" cx="32" cy="31" r="3.5" />
      <circle className="crown__jewel" cx="18" cy="31" r="2.5" />
      <circle className="crown__jewel" cx="46" cy="31" r="2.5" />
    </svg>
  );
}

export default Mark;
