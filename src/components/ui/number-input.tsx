"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max"> & {
  value: number | null;
  onValueChange: (n: number) => void;
  min?: number;
  max?: number;
  /** Allow a decimal point (weights, sleep). */
  decimal?: boolean;
  /** "live" reports every valid keystroke; "blur" only when the field loses focus or Enter is pressed. */
  commit?: "live" | "blur";
  /** Show an empty box instead of 0. */
  blankZero?: boolean;
  unstyled?: boolean;
};

/**
 * A number box you can actually type in: it can be cleared, holds any digits
 * while you type, and only snaps into [min, max] when you leave the field.
 */
export const NumberInput = React.forwardRef<HTMLInputElement, Props>(function NumberInput(
  { value, onValueChange, min = 0, max = 100000, decimal, commit = "live", blankZero, unstyled, className, onBlur, onFocus, onKeyDown, ...rest },
  ref,
) {
  const show = (n: number | null) => (n === null || (blankZero && n === 0) ? "" : String(n));
  const [text, setText] = React.useState(show(value));
  const focused = React.useRef(false);

  // follow outside changes (e.g. +5 buttons) while not typing
  React.useEffect(() => {
    if (!focused.current) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, blankZero]);

  const parse = (s: string) => {
    if (s === "" || s === ".") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  function finish() {
    focused.current = false;
    const n = parse(text);
    if (n === null && value === null) return setText("");
    if (n === null) {
      // left empty: keep 0 if that's allowed, otherwise go back to the last value
      if (min <= 0) {
        if (value !== 0) onValueChange(0);
        setText(show(0));
      } else setText(show(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, n));
    onValueChange(clamped);
    setText(show(clamped));
  }

  return (
    <input
      ref={ref}
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      pattern={decimal ? "[0-9]*[.]?[0-9]*" : "[0-9]*"}
      autoComplete="off"
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onChange={(e) => {
        let s = e.target.value.replace(decimal ? /[^0-9.]/g : /\D/g, "");
        if (decimal) {
          const i = s.indexOf(".");
          if (i !== -1) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, "").slice(0, 2);
        }
        s = s.slice(0, 7);
        setText(s);
        const n = parse(s);
        if (commit === "live" && n !== null && n >= min && n <= max) onValueChange(n);
      }}
      onBlur={(e) => {
        finish();
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        onKeyDown?.(e);
      }}
      className={cn(
        !unstyled &&
          "h-12 w-full rounded-xl border border-line bg-surface-2 px-4 text-[16px] text-fg tabular placeholder:text-dim outline-none transition focus:border-volt/60 focus:ring-2 focus:ring-volt/20 disabled:opacity-50",
        className,
      )}
      {...rest}
    />
  );
});
