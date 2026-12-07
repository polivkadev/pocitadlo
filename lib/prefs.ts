// Small settings kept in localStorage, read with useSyncExternalStore so the
// prerendered page uses the default during hydration without a mismatch.
import { useSyncExternalStore } from "react";

export function storedValue<T extends string>(key: string, fallback: T, allowed: readonly T[]) {
  const listeners = new Set<() => void>();
  const read = (): T => {
    try {
      const v = localStorage.getItem(key) as T | null;
      return v !== null && allowed.includes(v) ? v : fallback;
    } catch {
      return fallback;
    }
  };
  const write = (v: T) => {
    try {
      localStorage.setItem(key, v);
    } catch {}
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const use = () => useSyncExternalStore(subscribe, read, () => fallback);
  return { read, write, use };
}
