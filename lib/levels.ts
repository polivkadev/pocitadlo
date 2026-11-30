export type Operation = "+" | "-" | "·" | ":";

export interface Question {
  a: number;
  b: number;
  op: Operation;
  answer: number; // the number she types: the result, or the missing number
  result: number; // a op b
  missing?: "a" | "b"; // "7 + _ = 15": she types the missing number instead of the result
}

export type Group = "addsub" | "mul";

export const GROUPS: { id: Group; name: string; icon: string }[] = [
  { id: "addsub", name: "Sčítání a odčítání", icon: "➕" },
  { id: "mul", name: "Násobilka", icon: "✖️" },
];

export interface Level {
  id: string; // stored in records and tracking events; never change an existing one
  group: Group;
  name: string;
  subtitle: string;
  color: string;
  bgColor: string;
  generate: () => Question[];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// n random questions, no exact repeats (mulPool lists 2 · 2 once, but be safe).
function pick(pool: Question[], n = 10): Question[] {
  const seen = new Set<string>();
  return shuffle(pool)
    .filter((x) => {
      const k = `${x.a}${x.op}${x.b}${x.missing ?? ""}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, n);
}

// Takes `each` questions from every pool, so a mixed level covers all of them.
function mix(pools: Question[][], each: number): Question[] {
  return shuffle(pools.flatMap((p) => pick(p, each)));
}

function calc(a: number, op: Operation, b: number): number {
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "·") return a * b;
  return a / b;
}

function q(a: number, op: Operation, b: number, missing?: "a" | "b"): Question {
  const result = calc(a, op, b);
  const answer = missing === "a" ? a : missing === "b" ? b : result;
  return { a, b, op, result, answer, missing };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const tens = range(1, 9).map((t) => t * 10);
const ones = (n: number) => n % 10;

// ---- Sčítání a odčítání ----

// +/− do 10
function pool1(): Question[] {
  const pool: Question[] = [];
  for (const a of range(1, 10))
    for (const b of range(1, 10)) {
      if (a + b <= 10) pool.push(q(a, "+", b));
      if (a - b >= 1) pool.push(q(a, "-", b));
    }
  return pool;
}

// +/− 10–20 without crossing ten
function pool2(): Question[] {
  const pool: Question[] = [];
  for (const a of range(10, 20))
    for (const b of range(1, 10)) {
      if (a + b <= 20) pool.push(q(a, "+", b));
      if (a - b >= 10) pool.push(q(a, "-", b));
    }
  return pool;
}

// Crossing ten: 8 + 5, 13 − 5
function pool3(): Question[] {
  const pool: Question[] = [];
  for (const a of range(2, 9)) for (const b of range(2, 9)) if (a + b > 10) pool.push(q(a, "+", b));
  for (const a of range(11, 19)) for (const b of range(2, 9)) if (a - b <= 9) pool.push(q(a, "-", b));
  return pool;
}

// Whole tens, and tens with ones: 30 + 40, 90 − 60 | 50 + 7, 67 − 7
function pool4Tens(): Question[] {
  const pool: Question[] = [];
  for (const a of tens)
    for (const b of tens) {
      if (a + b <= 100) pool.push(q(a, "+", b));
      if (a - b >= 10) pool.push(q(a, "-", b));
    }
  return pool;
}
function pool4Ones(): Question[] {
  const pool: Question[] = [];
  for (const t of tens)
    for (const u of range(1, 9)) {
      pool.push(q(t, "+", u));
      pool.push(q(t + u, "-", u));
    }
  return pool;
}

// Two-digit ± one digit or whole tens, no crossing: 34 + 5, 47 − 3, 52 + 30
function pool5(): Question[] {
  const pool: Question[] = [];
  for (const a of range(21, 98)) {
    if (ones(a) === 0) continue;
    for (const u of range(1, 8)) {
      if (ones(a) + u <= 9) pool.push(q(a, "+", u));
      if (ones(a) - u >= 1) pool.push(q(a, "-", u));
    }
    for (const t of tens) {
      if (a + t <= 99) pool.push(q(a, "+", t));
      if (a - t >= 11) pool.push(q(a, "-", t));
    }
  }
  return pool;
}

// Two-digit ± one digit across a ten: 38 + 5, 42 − 7, 40 − 3
function pool6(): Question[] {
  const pool: Question[] = [];
  for (const a of range(11, 99))
    for (const u of range(2, 9)) {
      if (ones(a) !== 0 && ones(a) + u >= 10 && a + u <= 100) pool.push(q(a, "+", u));
      if (a >= 20 && ones(a) < u) pool.push(q(a, "-", u));
    }
  return pool;
}

// Missing number in the teens: 7 + _ = 15, 14 − _ = 9, _ + 6 = 13
function pool7(): Question[] {
  const pool: Question[] = [];
  for (const a of range(2, 19))
    for (const b of range(2, 9)) {
      if (a + b >= 11 && a + b <= 20) {
        pool.push(q(a, "+", b, "b"));
        if (a <= 9) pool.push(q(a, "+", b, "a"));
      }
      if (a >= 11 && a - b >= 1) pool.push(q(a, "-", b, "b"));
    }
  return pool;
}

// Two-digit ± two-digit, no crossing: 34 + 25, 56 − 23
function pool8(): Question[] {
  const pool: Question[] = [];
  for (const a of range(11, 98))
    for (const b of range(11, 88)) {
      if (ones(a) === 0 || ones(b) === 0) continue;
      if (ones(a) + ones(b) <= 9 && a + b <= 99) pool.push(q(a, "+", b));
      if (ones(a) > ones(b) && a - b >= 11) pool.push(q(a, "-", b));
    }
  return pool;
}

// Two-digit ± two-digit across a ten: 38 + 47, 62 − 25
function pool9(): Question[] {
  const pool: Question[] = [];
  for (const a of range(11, 98))
    for (const b of range(11, 89)) {
      if (ones(a) === 0 || ones(b) === 0) continue;
      if (ones(a) + ones(b) >= 10 && a + b <= 100) pool.push(q(a, "+", b));
      if (ones(a) < ones(b) && a - b >= 2) pool.push(q(a, "-", b));
    }
  return pool;
}

// Missing number up to 100: to the next ten (36 + _ = 40) and across one (72 − _ = 65)
function poolMissing100(): Question[] {
  const pool: Question[] = [];
  for (const a of range(21, 98)) {
    if (ones(a) === 0) continue;
    pool.push(q(a, "+", 10 - ones(a), "b"));
    for (const u of range(2, 9)) if (ones(a) < u) pool.push(q(a, "-", u, "b"));
  }
  return pool;
}

// ---- Násobilka ----

// r · n for every row r (n from 2; × 1 is too easy), in both orders (2 · 7 and 7 · 2)
function mulPool(rows: number[]): Question[] {
  const pool: Question[] = [];
  for (const r of rows)
    for (const n of range(2, 10)) {
      pool.push(q(r, "·", n));
      if (n !== r) pool.push(q(n, "·", r));
    }
  return pool;
}

// (r · n) : r = n
function divPool(rows: number[]): Question[] {
  const pool: Question[] = [];
  for (const r of rows) for (const n of range(2, 10)) pool.push(q(r * n, ":", r));
  return pool;
}

const ALL_ROWS = range(2, 10);

export const LEVELS: Level[] = [
  { id: "level1", group: "addsub", name: "Level 1", subtitle: "+/− do 10", color: "text-orange-600", bgColor: "bg-orange-50 border-orange-200", generate: () => pick(pool1()) },
  { id: "level2", group: "addsub", name: "Level 2", subtitle: "+/− 10 − 20", color: "text-purple-600", bgColor: "bg-purple-50 border-purple-200", generate: () => pick(pool2()) },
  { id: "level3", group: "addsub", name: "Level 3", subtitle: "+/− přes 10", color: "text-green-600", bgColor: "bg-green-50 border-green-200", generate: () => pick(pool3()) },
  { id: "level4", group: "addsub", name: "Level 4", subtitle: "Desítky (30 + 40, 67 − 7)", color: "text-sky-600", bgColor: "bg-sky-50 border-sky-200", generate: () => mix([pool4Tens(), pool4Ones()], 5) },
  { id: "level5", group: "addsub", name: "Level 5", subtitle: "Do 100 bez přechodu (34 + 5)", color: "text-rose-600", bgColor: "bg-rose-50 border-rose-200", generate: () => pick(pool5()) },
  { id: "level6", group: "addsub", name: "Level 6", subtitle: "Do 100 přes desítku (38 + 5)", color: "text-teal-600", bgColor: "bg-teal-50 border-teal-200", generate: () => pick(pool6()) },
  { id: "level7", group: "addsub", name: "Level 7", subtitle: "Kolik chybí? (7 + _ = 15)", color: "text-indigo-600", bgColor: "bg-indigo-50 border-indigo-200", generate: () => pick(pool7()) },
  { id: "level8", group: "addsub", name: "Level 8", subtitle: "Dvojciferná (34 + 25)", color: "text-lime-700", bgColor: "bg-lime-50 border-lime-200", generate: () => pick(pool8()) },
  { id: "level9", group: "addsub", name: "Level 9", subtitle: "Dvojciferná přes desítku (38 + 47)", color: "text-pink-600", bgColor: "bg-pink-50 border-pink-200", generate: () => pick(pool9()) },
  { id: "level10", group: "addsub", name: "Level 10", subtitle: "Velký mix do 100", color: "text-amber-600", bgColor: "bg-amber-100 border-amber-300", generate: () => mix([pool5(), pool6(), pool8(), pool9(), poolMissing100()], 2) },

  { id: "nasobilka1", group: "mul", name: "Level 1", subtitle: "Násobení 2, 5, 10", color: "text-red-600", bgColor: "bg-red-50 border-red-200", generate: () => pick(mulPool([2, 5, 10])) },
  { id: "nasobilka2", group: "mul", name: "Level 2", subtitle: "Dělení 2, 5, 10", color: "text-orange-600", bgColor: "bg-orange-50 border-orange-200", generate: () => pick(divPool([2, 5, 10])) },
  { id: "nasobilka3", group: "mul", name: "Level 3", subtitle: "Násobení 3, 4", color: "text-emerald-600", bgColor: "bg-emerald-50 border-emerald-200", generate: () => pick(mulPool([3, 4])) },
  { id: "nasobilka4", group: "mul", name: "Level 4", subtitle: "Dělení 3, 4", color: "text-cyan-600", bgColor: "bg-cyan-50 border-cyan-200", generate: () => pick(divPool([3, 4])) },
  { id: "nasobilka5", group: "mul", name: "Level 5", subtitle: "Násobení 6, 7", color: "text-blue-600", bgColor: "bg-blue-50 border-blue-200", generate: () => pick(mulPool([6, 7])) },
  { id: "nasobilka6", group: "mul", name: "Level 6", subtitle: "Násobení 8, 9", color: "text-violet-600", bgColor: "bg-violet-50 border-violet-200", generate: () => pick(mulPool([8, 9])) },
  { id: "nasobilka7", group: "mul", name: "Level 7", subtitle: "Dělení 6, 7, 8, 9", color: "text-fuchsia-600", bgColor: "bg-fuchsia-50 border-fuchsia-200", generate: () => pick(divPool([6, 7, 8, 9])) },
  { id: "nasobilka8", group: "mul", name: "Level 8", subtitle: "Celá násobilka (· a :)", color: "text-amber-600", bgColor: "bg-amber-100 border-amber-300", generate: () => pick([...mulPool(ALL_ROWS), ...divPool(ALL_ROWS)]) },
];

// How a wrong answer is logged: "3+7=11", or "7+[9]=15" when she filled in a missing number.
export function wrongText(x: Question, typed: number): string {
  if (x.missing === "a") return `[${typed}]${x.op}${x.b}=${x.result}`;
  if (x.missing === "b") return `${x.a}${x.op}[${typed}]=${x.result}`;
  return `${x.a}${x.op}${x.b}=${typed}`;
}
