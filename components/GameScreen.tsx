"use client";
import { useEffect, useState, useCallback } from "react";
import { LEVELS, Question, wrongText } from "@/lib/levels";
import { useTimer, formatTime } from "@/lib/timer";
import NumberKeypad from "./NumberKeypad";
import { track } from "@/lib/track";
import { useChristmas } from "@/lib/season";
import { playCorrect, playWrong } from "@/lib/sound";

interface Props {
  levelId: string;
  onComplete: (seconds: number, mistakes: number, wrong: string[]) => void;
  onBack: () => void;
}

// "-" is stored and logged as a plain hyphen; show a real minus sign.
function sign(op: Question["op"]) {
  return op === "-" ? "−" : op;
}

export default function GameScreen({ levelId, onComplete, onBack }: Props) {
  const level = LEVELS.find((l) => l.id === levelId)!;
  const christmas = useChristmas();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [current, setCurrent] = useState(0);
  const [input, setInput] = useState("");
  const [shake, setShake] = useState(false);
  const [flash, setFlash] = useState<"" | "correct" | "wrong">("");
  const [wrong, setWrong] = useState<string[]>([]);
  const { elapsed, reset } = useTimer(questions.length > 0);

  useEffect(() => {
    reset();
    setQuestions(level.generate());
    setCurrent(0);
    setInput("");
    setWrong([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelId]);

  const q = questions[current];

  const handleConfirm = useCallback(() => {
    if (!input) return;
    const userAnswer = parseInt(input, 10);
    if (userAnswer === q?.answer) {
      if (christmas) playCorrect();
      setFlash("correct");
      setTimeout(() => {
        setFlash("");
        if (current + 1 >= questions.length) {
          onComplete(elapsed, wrong.length, wrong);
        } else {
          setCurrent((c) => c + 1);
          setInput("");
        }
      }, 400);
    } else {
      if (christmas) playWrong();
      setWrong((w) => [...w, wrongText(q, userAnswer)]);
      setShake(true);
      setFlash("wrong");
      setTimeout(() => {
        setShake(false);
        setFlash("");
        setInput("");
      }, 600);
    }
  }, [input, q, current, questions.length, elapsed, wrong, onComplete, christmas]);

  function handleBack() {
    track({ type: "quit", level: levelId, seconds: elapsed, question: current + 1, mistakes: wrong.length });
    onBack();
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key >= "0" && e.key <= "9") setInput((prev) => (prev.length < 3 ? prev + e.key : prev));
      else if (e.key === "Backspace") setInput((prev) => prev.slice(0, -1));
      else if (e.key === "Enter") handleConfirm();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleConfirm]);

  if (!q) return null;

  const answerBg =
    flash === "correct"
      ? "bg-emerald-100 border-emerald-400"
      : flash === "wrong"
      ? "bg-red-100 border-red-400"
      : "bg-white border-slate-200";

  const answerBox = (
    <div
      className={`${q.missing ? "w-28" : "w-36"} h-20 shrink-0 relative rounded-2xl border-2 flex items-center justify-center text-5xl font-extrabold text-slate-700 transition-colors ${answerBg}`}
    >
      {input || <span className="text-slate-300">?</span>}
      {christmas && flash === "correct" && (
        <span className="animate-pop absolute -top-5 -right-5 text-4xl">⭐</span>
      )}
    </div>
  );

  return (
    <div className={`min-h-screen flex flex-col ${christmas ? "relative z-10" : "bg-amber-50"}`}>
      <header className="flex items-center px-5 pt-10 pb-4 gap-3">
        <button
          onClick={handleBack}
          className="text-2xl text-slate-400 active:text-slate-600 transition-colors p-1"
          aria-label="Zpět"
        >
          ←
        </button>
        <div>
          <h2 className={`text-xl font-extrabold leading-tight ${level.color}`}>{level.name}</h2>
          <p className="text-xs text-slate-400">{level.subtitle}</p>
        </div>
        <div className="ml-auto flex items-center gap-1 text-slate-500 text-sm font-mono">
          🕐 {formatTime(elapsed)}
        </div>
      </header>

      <div className="px-5 mb-2 text-center">
        <p className="text-slate-400 text-sm font-semibold">
          {current + 1} / {questions.length}
        </p>
        <div className={`mt-1 ${christmas ? "h-3 bg-white/80" : "h-2 bg-slate-200"} rounded-full overflow-hidden`}>
          <div
            className={`h-full rounded-full transition-all duration-300 ${christmas ? "candy-cane" : "bg-amber-400"}`}
            style={{ width: `${(current / questions.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-5 gap-6">
        {q.missing ? (
          <div
            className={`flex items-center gap-3 text-5xl sm:text-6xl font-extrabold text-slate-700 tracking-tight ${
              shake ? "animate-shake" : ""
            }`}
          >
            {q.missing === "a" ? answerBox : <span>{q.a}</span>}
            <span>{sign(q.op)}</span>
            {q.missing === "b" ? answerBox : <span>{q.b}</span>}
            <span>=</span>
            <span>{q.result}</span>
          </div>
        ) : (
          <>
            <div
              className={`text-7xl font-extrabold text-slate-700 tracking-tight transition-all ${
                shake ? "animate-shake" : ""
              }`}
            >
              {q.a} {sign(q.op)} {q.b}
            </div>
            {answerBox}
          </>
        )}

        <NumberKeypad
          onDigit={(d) => setInput((prev) => (prev.length < 3 ? prev + d : prev))}
          onBackspace={() => setInput((prev) => prev.slice(0, -1))}
          onConfirm={handleConfirm}
        />
      </div>
    </div>
  );
}
