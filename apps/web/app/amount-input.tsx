"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "type" | "onChange"> & {
  stepAmount?: number;
  value: string;
  onChange: (digits: string) => void;
};

export function AmountInput({ value, onChange, name, stepAmount, ref, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const formatted = value.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  useLayoutEffect(() => {
    const el = input.current;
    if (!el || caret.current === null) return;
    const next = formatted.length - caret.current;
    el.setSelectionRange(next, next);
    caret.current = null;
  }, [formatted]);

  return (
    <>
      {name && <input type="hidden" name={name} value={value} />}
      <input
        {...props}
        ref={(el) => {
          input.current = el;
          if (typeof ref === "function") return ref(el);
          if (ref) ref.current = el;
        }}
        type="text"
        inputMode="numeric"
        maxLength={16}
        value={formatted}
        onKeyDown={(event) => {
          const el = event.currentTarget;
          const pos = el.selectionStart;
          if (pos === null || pos !== el.selectionEnd) return;
          if (event.key === "Backspace" && formatted[pos - 1] === ".")
            el.setSelectionRange(pos - 1, pos - 1);
          if (event.key === "Delete" && formatted[pos] === ".")
            el.setSelectionRange(pos + 1, pos + 1);
        }}
        onChange={(event) => {
          const el = event.currentTarget;
          if (!/^[\d.]*$/.test(el.value)) return;
          const digits = el.value.replaceAll(".", "").replace(/^0+(?=\d)/, "");
          if (digits === value) return;
          const right = el.value
            .slice(el.selectionStart ?? el.value.length)
            .replaceAll(".", "").length;
          caret.current = right + Math.floor(Math.max(0, right - 1) / 3);
          if (stepAmount)
            el.setCustomValidity(
              digits &&
                (Number(digits) > 1_000_000_000 ||
                  Number(digits) < stepAmount ||
                  Number(digits) % stepAmount !== 0)
                ? `Nhập bội số của ${stepAmount.toLocaleString("vi-VN")} đ, tối đa 1 tỷ đ.`
                : "",
            );
          onChange(digits);
        }}
      />
    </>
  );
}
