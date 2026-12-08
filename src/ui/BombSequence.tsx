import { useEffect, useRef, useState, type ReactNode } from "react";

import type { BombEvent } from "../game/bomb";
import { Bomb, FizzlePuff } from "./Mark";

/**
 * The detonation timing budget. The fuse is 900ms and the burst 400ms, so the
 * whole sequence is 1300ms: comfortably inside the 1.4s limit. Reduced motion
 * keeps the same burst but shortens the telegraph to a 250ms static highlight.
 *
 * Every boundary below is a JS timer owned by this component. CSS animations
 * never decide when the engine commits.
 */
export const BOMB_FUSE_MS = 900;
export const BOMB_BURST_MS = 400;
export const BOMB_REDUCED_FUSE_MS = 250;
export const BOMB_SEQUENCE_MS = BOMB_FUSE_MS + BOMB_BURST_MS;

/** `idle` only between sequences; every other phase keeps the board locked. */
export type BombSequencePhase = "idle" | "fuse" | "burst" | "fizzle";

export interface BombSequenceProps {
  /**
   * The engine's fixed bomb event. The sequence reads the target and outcome
   * from it and never recalculates either.
   */
  event: BombEvent | null;
  /** The reactive prefers-reduced-motion preference. */
  reducedMotion?: boolean | undefined;
  /** Commit the engine's pending bomb; called exactly once at the burst boundary. */
  onCommit: () => void;
  /** Called after the 400ms burst, when placement may resume. */
  onFinish?: (() => void) | undefined;
  /**
   * Test-only fuse override. Production leaves this undefined so the sequence
   * uses the designed 900ms fuse (250ms under reduced motion).
   */
  fuseMs?: number | undefined;
  /** The board and any surrounding stage content. */
  children?: ReactNode;
}

const SQUARE_COUNT = 9;
const PARTICLE_COUNT = 6;

function joinClasses(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** The cartoon starburst drawn at the centre of a hit. */
function Burst({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={joinClasses("bomb-sequence__burst", className)}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      data-bomb-burst="true"
    >
      <path
        className="bomb-sequence__burst-ray"
        d="M50 3 L58 32 L86 17 L69 42 L97 50 L69 58 L86 83 L58 68 L50 97 L42 68 L14 83 L31 58 L3 50 L31 42 L14 17 L42 32 Z"
      />
      <circle className="bomb-sequence__burst-core" cx="50" cy="50" r="17" />
    </svg>
  );
}

/**
 * One bomb theatre: a glowing target highlight, a fuse that ends in a commit,
 * then a 400ms KA-BOOM burst or FIZZLE puff before the board unlocks.
 *
 * The component owns every timer. Its effect returns a cleanup that clears
 * both the fuse and burst timers, so unmounting (including quitting a match)
 * cannot produce a late commit. The parent passes the event the engine fixed
 * at roll time; this component only renders and times it.
 */
export default function BombSequence({
  event,
  reducedMotion = false,
  onCommit,
  onFinish,
  fuseMs,
  children,
}: BombSequenceProps) {
  const [phase, setPhase] = useState<BombSequencePhase>("idle");
  const [activeEvent, setActiveEvent] = useState<BombEvent | null>(null);
  const committedRef = useRef(false);
  const reducedMotionRef = useRef(reducedMotion);
  const onCommitRef = useRef(onCommit);
  const onFinishRef = useRef(onFinish);

  // Keep the latest callbacks without restarting a running sequence.
  useEffect(() => {
    onCommitRef.current = onCommit;
    onFinishRef.current = onFinish;
  }, [onCommit, onFinish]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    if (event === null) {
      setActiveEvent(null);
      setPhase("idle");
      return;
    }

    setActiveEvent(event);
    setPhase("fuse");
    committedRef.current = false;

    // The preference is sampled at sequence start. Board chrome still observes
    // changes reactively; a running fuse keeps its agreed timing.
    const reduced = reducedMotionRef.current;
    // Reduced motion always wins, even when a test supplies a longer override.
    const fuseDuration = reduced
      ? Math.min(fuseMs ?? BOMB_REDUCED_FUSE_MS, BOMB_REDUCED_FUSE_MS)
      : (fuseMs ?? BOMB_FUSE_MS);
    const timers: number[] = [];

    const commitTimer = window.setTimeout(() => {
      if (committedRef.current) {
        return;
      }
      committedRef.current = true;
      setPhase(event.outcome === "hit" ? "burst" : "fizzle");
      onCommitRef.current();

      const finishTimer = window.setTimeout(() => {
        setActiveEvent(null);
        setPhase("idle");
        onFinishRef.current?.();
      }, BOMB_BURST_MS);
      timers.push(finishTimer);
    }, fuseDuration);
    timers.push(commitTimer);

    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
  }, [event, fuseMs]);

  const active = phase !== "idle" && activeEvent !== null;
  const target = active ? activeEvent.square : null;
  const outcome = active ? activeEvent.outcome : null;
  const shaking = phase === "burst" && !reducedMotion;

  return (
    <div
      className={joinClasses(
        "bomb-stage",
        active ? "bomb-stage--sequencing" : null,
        shaking ? "bomb-stage--shake" : null,
      )}
      data-bomb-phase={phase}
      data-bomb-outcome={outcome ?? undefined}
      data-bomb-target={target ?? undefined}
      data-motion={reducedMotion ? "reduced" : "full"}
      aria-busy={active ? true : undefined}
    >
      {children}

      {active ? (
        <div className="bomb-sequence" data-bomb-overlay="true">
          <div className="bomb-sequence__grid" aria-hidden="true">
            {Array.from({ length: SQUARE_COUNT }, (_, square) => {
              const isTarget = square === target;
              return (
                <span
                  key={square}
                  className={joinClasses(
                    "bomb-sequence__cell",
                    isTarget ? "bomb-sequence__cell--target" : null,
                  )}
                  data-bomb-target-square={isTarget ? square : undefined}
                >
                  {isTarget && phase === "fuse" ? (
                    <Bomb className="bomb-sequence__bomb" />
                  ) : null}
                </span>
              );
            })}
          </div>

          {phase === "burst" ? (
            <div className="bomb-sequence__theatre">
              {reducedMotion ? null : (
                <>
                  <Burst className="bomb-sequence__burst" />
                  <span className="bomb-sequence__particles" aria-hidden="true">
                    {Array.from({ length: PARTICLE_COUNT }, (_, index) => (
                      <span
                        key={index}
                        className={`bomb-sequence__particle bomb-sequence__particle--${index + 1}`}
                        data-bomb-particle="true"
                      />
                    ))}
                  </span>
                </>
              )}
              <p className="bomb-sequence__label">KA-BOOM!</p>
            </div>
          ) : null}

          {phase === "fizzle" ? (
            <div className="bomb-sequence__theatre">
              <FizzlePuff className="bomb-sequence__fizzle" />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
