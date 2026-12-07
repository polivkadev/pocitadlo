"use client";
import { useEffect, useState } from "react";
import LevelSelectScreen from "@/components/LevelSelectScreen";
import GameScreen from "@/components/GameScreen";
import ResultsScreen from "@/components/ResultsScreen";
import { getBestTime, saveBestTime } from "@/lib/storage";
import { track } from "@/lib/track";
import { Group, LEVELS } from "@/lib/levels";
import { storedValue } from "@/lib/prefs";
import { useChristmas } from "@/lib/season";
import { playFinish, unlockAudio } from "@/lib/sound";
import Snow from "@/components/Snow";

// The tab she used last.
const tabSetting = storedValue<Group>("pocitadlo_tab", "addsub", [
  "addsub",
  "mul",
]);

type View = "levelSelect" | "game" | "results";

export default function Home() {
  const [view, setView] = useState<View>("levelSelect");
  const [activeLevel, setActiveLevel] = useState<string | null>(null);
  const [finishedSeconds, setFinishedSeconds] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [previousBest, setPreviousBest] = useState<number | null>(null);
  const tab = tabSetting.use();
  const christmas = useChristmas();

  useEffect(() => {
    track({ type: "open" });
    // iPadOS allows sound only after a tap; unlock audio on the first one.
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    return () => window.removeEventListener("pointerdown", unlockAudio);
  }, []);

  function startLevel(levelId: string) {
    const group = LEVELS.find((l) => l.id === levelId)?.group;
    if (group && group !== tab) tabSetting.write(group);
    track({ type: "start", level: levelId });
    setActiveLevel(levelId);
    setView("game");
  }

  function handleComplete(seconds: number, mistakes: number, wrong: string[]) {
    if (!activeLevel) return;
    const prev = getBestTime(activeLevel);
    setPreviousBest(prev);
    const newBest = saveBestTime(activeLevel, seconds);
    track({
      type: "finish",
      level: activeLevel,
      seconds,
      mistakes,
      wrong,
      best: newBest,
    });
    if (christmas) playFinish(newBest);
    setIsNewBest(newBest);
    setFinishedSeconds(seconds);
    setView("results");
  }

  return (
    <div className={christmas ? "xmas-bg min-h-screen" : ""}>
      {christmas && <Snow />}
      {screen()}
    </div>
  );

  function screen() {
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

    return (
      <LevelSelectScreen
        tab={tab}
        onTabChange={tabSetting.write}
        onSelectLevel={startLevel}
      />
    );
  }
}
