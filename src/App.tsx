import { useState } from "react";

import type { MatchResult } from "./game/match";
import type { Rng } from "./game/rng";
import MatchScreen from "./ui/MatchScreen";
import StartScreen, { type AliasSlots } from "./ui/StartScreen";
import "./ui/ui.css";

export interface AppProps {
  /** Last aliases used in each slot; supplied by the data layer once wired. */
  rememberedAliases?: AliasSlots | undefined;
  /** Called once for each finished match, for the caller's recording path. */
  onMatchFinished?: ((result: MatchResult) => void) | undefined;
  /** Injected in tests; production uses the URL seed or Math.random. */
  rng?: Rng | undefined;
}

type View =
  | { kind: "start"; aliases: AliasSlots }
  | { kind: "match"; aliases: AliasSlots };

const EMPTY_ALIASES: AliasSlots = { X: "", O: "" };

/**
 * Composition root. Navigation is plain in-memory state: the start screen
 * hands two validated aliases to the match screen, and quitting or changing
 * players returns to the start screen with those aliases prefilled.
 */
export default function App({ rememberedAliases, onMatchFinished, rng }: AppProps) {
  const [view, setView] = useState<View>({
    kind: "start",
    aliases: rememberedAliases ?? EMPTY_ALIASES,
  });

  function returnToStart(aliases: AliasSlots): void {
    setView({ kind: "start", aliases });
  }

  if (view.kind === "start") {
    return (
      <StartScreen
        rememberedAliases={view.aliases}
        onStart={(aliasX, aliasO) => {
          setView({ kind: "match", aliases: { X: aliasX, O: aliasO } });
        }}
      />
    );
  }

  return (
    <MatchScreen
      aliasX={view.aliases.X}
      aliasO={view.aliases.O}
      onQuit={() => returnToStart(view.aliases)}
      onChangePlayers={() => returnToStart(view.aliases)}
      onMatchFinished={onMatchFinished}
      rng={rng}
    />
  );
}
