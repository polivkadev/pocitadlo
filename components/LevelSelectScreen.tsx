"use client";
import { useEffect, useState } from "react";
import { GROUPS, Group, LEVELS } from "@/lib/levels";
import { getBestTime } from "@/lib/storage";
import { useChristmas } from "@/lib/season";
import { soundSetting } from "@/lib/sound";

interface Props {
  tab: Group;
  onTabChange: (tab: Group) => void;
  onSelectLevel: (levelId: string) => void;
}

export default function LevelSelectScreen({ tab, onTabChange, onSelectLevel }: Props) {
  const christmas = useChristmas();
  const sound = soundSetting.use();
  const [bestTimes, setBestTimes] = useState<Record<string, number | null>>({});

  useEffect(() => {
    const times: Record<string, number | null> = {};
    LEVELS.forEach((l) => {
      times[l.id] = getBestTime(l.id);
    });
    setBestTimes(times);
  }, []);

  return (
    <div className={`min-h-screen flex flex-col ${christmas ? "relative z-10" : "bg-amber-50"}`}>
      {christmas && (
        <button
          onClick={() => soundSetting.write(sound === "on" ? "off" : "on")}
          className="absolute top-2 right-2 text-2xl sm:text-3xl p-2 active:scale-90 transition-transform"
          aria-label={sound === "on" ? "Vypnout zvuk" : "Zapnout zvuk"}
        >
          {sound === "on" ? "🔔" : "🔕"}
        </button>
      )}
      <header className="pt-14 pb-5 px-6 text-center">
        {christmas ? (
          <>
            <h1 className="text-4xl sm:text-5xl font-extrabold text-red-600 tracking-tight drop-shadow-sm whitespace-nowrap">
              🎄 Počítadlo 🎄
            </h1>
            <p className="mt-1 text-sky-700/70 text-sm font-semibold">Veselé Vánoce! Vyber si level a počítej ⛄</p>
          </>
        ) : (
          <>
            <h1 className="text-5xl font-extrabold text-amber-500 tracking-tight drop-shadow-sm">
              Počítadlo
            </h1>
            <p className="mt-1 text-slate-400 text-sm">Vyber si level a počítej!</p>
          </>
        )}
      </header>

      <div className="px-5 pb-5 max-w-3xl mx-auto w-full">
        <div
          className={`flex gap-1 p-1 rounded-2xl bg-white border-2 shadow-sm ${christmas ? "border-red-100" : "border-amber-100"}`}
        >
          {GROUPS.map((g) => (
            <button
              key={g.id}
              onClick={() => onTabChange(g.id)}
              className={`flex-1 py-3 rounded-xl font-extrabold text-base sm:text-lg transition-colors ${
                tab === g.id
                  ? `${christmas ? "bg-red-500" : "bg-amber-400"} text-white shadow-sm`
                  : "text-slate-400 active:bg-amber-50"
              }`}
            >
              {g.icon} {g.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 px-5 pb-10 grid sm:grid-cols-2 content-start gap-4 max-w-3xl mx-auto w-full">
        {LEVELS.filter((l) => l.group === tab).map((level) => {
          const best = bestTimes[level.id];
          return (
            <button
              key={level.id}
              onClick={() => onSelectLevel(level.id)}
              className={`w-full flex items-center justify-between gap-3 rounded-3xl border-2 px-6 py-5 text-left shadow-sm active:scale-[0.98] transition-transform ${level.bgColor}`}
            >
              <div>
                <p className={`text-xl font-extrabold ${level.color}`}>{level.name}</p>
                <p className="text-slate-500 text-sm mt-0.5">{level.subtitle}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {best != null ? (
                  <span
                    className={`flex items-center gap-1 text-sm font-bold px-3 py-1.5 rounded-full bg-white border ${level.color} border-current`}
                  >
                    🏆 {best}s
                  </span>
                ) : (
                  <span className="text-slate-300 text-xl font-bold tracking-widest">− −</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <p className={`pb-4 text-center text-xs ${christmas ? "text-sky-700/40" : "text-slate-300"}`}>
        verze {process.env.NEXT_PUBLIC_APP_VERSION}
      </p>
    </div>
  );
}
