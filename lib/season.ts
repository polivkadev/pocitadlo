// The Christmas look is on from 1 December to 6 January (Tři králové) and
// switches itself off afterwards; no deploy needed.
import { useSyncExternalStore } from "react";

export function isChristmas(d = new Date()): boolean {
  const m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 6);
}

const noop = () => () => {};
// The prerendered HTML uses the build date (inlined by next.config.ts), so
// there's no flash when building and playing in the same season.
const atBuild = process.env.NEXT_PUBLIC_BUILT_IN_CHRISTMAS === "1";

export function useChristmas(): boolean {
  return useSyncExternalStore(noop, () => isChristmas(), () => atBuild);
}
