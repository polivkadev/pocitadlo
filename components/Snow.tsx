"use client";
// Falling snowflakes over the whole screen. Positions come from the flake's
// index, not Math.random, so server and client render the same markup.

const FLAKES = Array.from({ length: 28 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    left: `${(r(1) * 100).toFixed(1)}%`,
    size: 10 + Math.round(r(2) * 14),
    duration: 9 + r(3) * 10,
    delay: -r(4) * 19,
    drift: Math.round(r(5) * 40 - 20),
    opacity: 0.5 + r(6) * 0.5,
  };
});

export default function Snow() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake absolute -top-8 text-white"
          style={
            {
              left: f.left,
              fontSize: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        >
          ❄
        </span>
      ))}
    </div>
  );
}
