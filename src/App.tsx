import { useRef, useState } from "react";

import type { MatchResult } from "./game/match";
import type { Rng } from "./game/rng";
import {
  STORAGE_WRITE_FAILED_REASON,
  createLedgerStore,
  type LedgerStore,
} from "./leaderboard/store";
import BoardPreview from "./ui/BoardPreview";
import LeaderboardScreen from "./ui/LeaderboardScreen";
import MatchScreen from "./ui/MatchScreen";
import Notice from "./ui/Notice";
import StartScreen, {
  type AliasSlots,
  type GameMode,
  type SoloMatchOptions,
} from "./ui/StartScreen";
import UltimateMatchScreen from "./ui/UltimateMatchScreen";
import "./styles/theme.css";
import "./ui/ui.css";

export interface AppProps {
  /** Last aliases used in each slot; takes precedence over stored slots. */
  rememberedAliases?: AliasSlots | undefined;
  /** Called once for each finished match, after the ledger write is attempted. */
  onMatchFinished?: ((result: MatchResult) => void) | undefined;
  /** Injected in tests; production uses the URL seed or Math.random. */
  rng?: Rng | undefined;
  /** Injected in tests; production uses this browser's local storage. */
  store?: LedgerStore | undefined;
}

type View =
  | { kind: "start"; aliases: AliasSlots; selectedMode: GameMode }
  | {
      kind: "match";
      aliases: AliasSlots;
      startAliases: AliasSlots;
      mode: GameMode;
      solo: SoloMatchOptions | null;
    }
  | { kind: "leaderboard"; aliases: AliasSlots; selectedMode: GameMode };

interface Boot {
  store: LedgerStore;
  slots: AliasSlots;
  notice: string | null;
}

function boot(storeProp: LedgerStore | undefined, remembered: AliasSlots | undefined): Boot {
  const store = storeProp ?? createLedgerStore();
  const loaded = store.load();
  return {
    store,
    slots: remembered ?? { ...loaded.ledger.slots },
    notice: loaded.status === "reset" ? loaded.reason : null,
  };
}

/** Development-only visual review route; never true in a production build. */
function isBoardPreviewRequest(): boolean {
  return (
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "board"
  );
}

/**
 * Selects the development board preview or the game. The preview is compiled
 * out of production builds together with its component.
 */
export default function App(props: AppProps) {
  if (import.meta.env.DEV && isBoardPreviewRequest()) {
    return <BoardPreview />;
  }
  return <GameApp {...props} />;
}

/**
 * Composition root. Navigation is plain in-memory state; the ledger store is
 * wired here so a finished match is recorded exactly once, remembered aliases
 * prefill the start screen, and storage trouble only surfaces a dismissible
 * notice instead of interrupting play.
 */
function GameApp({
  rememberedAliases,
  onMatchFinished,
  rng,
  store: storeProp,
}: AppProps) {
  const [booted] = useState(() => boot(storeProp, rememberedAliases));
  const [view, setView] = useState<View>({
    kind: "start",
    aliases: booted.slots,
    selectedMode: "classic",
  });
  const [notice, setNotice] = useState<string | null>(booted.notice);
  // The same finished-match object is handed over at most once, even if a
  // caller re-renders or the completion effect is observed twice.
  const recordedRef = useRef<MatchResult | null>(null);

  function returnToStart(aliases: AliasSlots, selectedMode: GameMode): void {
    setView({ kind: "start", aliases, selectedMode });
  }

  function openLeaderboard(aliases: AliasSlots, selectedMode: GameMode): void {
    setView({ kind: "leaderboard", aliases, selectedMode });
  }

  /**
   * Leave the leaderboard through the store rather than the view's stale copy
   * of the slots, so a reset clears the alias fields it just removed.
   */
  function closeLeaderboard(aliases: AliasSlots, selectedMode: GameMode): void {
    const loaded = booted.store.load();
    setView({
      kind: "start",
      selectedMode,
      aliases: loaded.status === "ok" ? { ...loaded.ledger.slots } : aliases,
    });
  }

  function startMatch(
    aliasX: string,
    aliasO: string,
    mode: GameMode,
    solo?: SoloMatchOptions,
  ): void {
    const slots = { X: aliasX, O: aliasO };
    const startAliases = view.kind === "start" ? view.aliases : booted.slots;
    if (solo !== undefined) {
      setView({ kind: "match", aliases: slots, startAliases, mode, solo });
      return;
    }
    const saved = booted.store.saveSlots(slots);
    if (!saved.ok) {
      setNotice(saved.reason);
    }
    setView({ kind: "match", aliases: slots, startAliases: slots, mode, solo: null });
  }

  function finishMatch(result: MatchResult): void {
    if (recordedRef.current !== result) {
      recordedRef.current = result;
      try {
        const saved = booted.store.recordMatch(result);
        if (!saved.ok) {
          setNotice(saved.reason);
        }
      } catch {
        // A store that throws unexpectedly must not take the game down.
        setNotice(STORAGE_WRITE_FAILED_REASON);
      }
    }
    onMatchFinished?.(result);
  }

  return (
    <>
      {notice === null ? null : (
        <Notice message={notice} onDismiss={() => setNotice(null)} />
      )}
      {view.kind === "start" ? (
        <StartScreen
          rememberedAliases={view.aliases}
          selectedMode={view.selectedMode}
          onModeChange={(selectedMode) =>
            setView((current) =>
              current.kind === "start" ? { ...current, selectedMode } : current,
            )
          }
          onStart={startMatch}
          onOpenLeaderboard={() => openLeaderboard(view.aliases, view.selectedMode)}
        />
      ) : view.kind === "match" ? (
        view.mode === "classic" ? (
          <MatchScreen
            aliasX={view.aliases.X}
            aliasO={view.aliases.O}
            solo={view.solo ?? undefined}
            onQuit={() => returnToStart(view.startAliases, view.mode)}
            onChangePlayers={() => returnToStart(view.startAliases, view.mode)}
            onOpenLeaderboard={() => openLeaderboard(view.startAliases, view.mode)}
            onMatchFinished={view.solo === null ? finishMatch : undefined}
            rng={rng}
          />
        ) : (
          <UltimateMatchScreen
            aliasX={view.aliases.X}
            aliasO={view.aliases.O}
            solo={view.solo ?? undefined}
            onQuit={() => returnToStart(view.startAliases, view.mode)}
            onChangePlayers={() => returnToStart(view.startAliases, view.mode)}
            onOpenLeaderboard={() => openLeaderboard(view.startAliases, view.mode)}
            onMatchFinished={view.solo === null ? finishMatch : undefined}
            rng={rng}
          />
        )
      ) : (
        <LeaderboardScreen
          store={booted.store}
          onBack={() => closeLeaderboard(view.aliases, view.selectedMode)}
        />
      )}
    </>
  );
}
