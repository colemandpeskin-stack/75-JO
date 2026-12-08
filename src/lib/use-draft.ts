"use client";
import * as React from "react";

/**
 * Text that survives leaving the page, closing the app or a failed send.
 * Cleared only when you call clear() (after it's actually posted).
 */
export function useDraft(key: string) {
  const storageKey = `lockin-draft:${key}`;
  const [value, setValue] = React.useState("");
  React.useEffect(() => {
    try {
      setValue(localStorage.getItem(storageKey) ?? "");
    } catch {
      /* storage blocked */
    }
  }, [storageKey]);
  const set = React.useCallback(
    (v: string) => {
      setValue(v);
      try {
        if (v) localStorage.setItem(storageKey, v);
        else localStorage.removeItem(storageKey);
      } catch {
        /* storage full or blocked */
      }
    },
    [storageKey],
  );
  const clear = React.useCallback(() => set(""), [set]);
  return [value, set, clear] as const;
}
