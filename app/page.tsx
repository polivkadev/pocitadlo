"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import LevelSelectScreen from "@/components/LevelSelectScreen";
import GameScreen from "@/components/GameScreen";
import ResultsScreen from "@/components/ResultsScreen";
import { getBestTime, saveBestTime } from "@/lib/storage";
import { track } from "@/lib/track";
import { Group, LEVELS } from "@/lib/levels";

// The tab she used last, kept in localStorage (read through useSyncExternalStore
// so the prerendered page starts on the first tab without a hydration mismatch).
const TAB_KEY = "pocitadlo_tab";
const tabListeners = new Set<() => void>();
function readTab(): Group {
  try {
    return localStorage.getItem(TAB_KEY) === "mul" ? "mul" : "addsub";
  } catch {
    return "addsub";
  }
}
function writeTab(t: Group) {
  try {
    localStorage.setItem(TAB_KEY, t);
  } catch {}
  tabListeners.forEach((l) => l());
}
function subscribeTab(l: () => void) {
  tabListeners.add(l);
  return () => tabListeners.delete(l);
}

type View = "levelSelect" | "game" | "results";

export default function Home() {
  const [view, setView] = useState<View>("levelSelect");
  const [activeLevel, setActiveLevel] = useState<string | null>(null);
  const [finishedSeconds, setFinishedSeconds] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [previousBest, setPreviousBest] = useState<number | null>(null);
  const tab = useSyncExternalStore(subscribeTab, readTab, () => "addsub" as Group);

  useEffect(() => {
    track({ type: "open" });
  }, []);

  function startLevel(levelId: string) {
    const group = LEVELS.find((l) => l.id === levelId)?.group;
    if (group && group !== tab) writeTab(group);
    track({ type: "start", level: levelId });
    setActiveLevel(levelId);
    setView("game");
  }

  function handleComplete(seconds: number, mistakes: number, wrong: string[]) {
    if (!activeLevel) return;
    const prev = getBestTime(activeLevel);
    setPreviousBest(prev);
    const newBest = saveBestTime(activeLevel, seconds);
    track({ type: "finish", level: activeLevel, seconds, mistakes, wrong, best: newBest });
    setIsNewBest(newBest);
    setFinishedSeconds(seconds);
    setView("results");
  }

  if (view === "game" && activeLevel) {
    return (
      <GameScreen
        levelId={activeLevel}
        onComplete={handleComplete}
        onBack={() => setView("levelSelect")}
      />
    );
  }

  if (view === "results" && activeLevel) {
    return (
      <ResultsScreen
        levelId={activeLevel}
        seconds={finishedSeconds}
        isNewBest={isNewBest}
        previousBest={previousBest}
        onRetry={() => startLevel(activeLevel)}
        onBack={() => setView("levelSelect")}
      />
    );
  }

  return <LevelSelectScreen tab={tab} onTabChange={writeTab} onSelectLevel={startLevel} />;
}
