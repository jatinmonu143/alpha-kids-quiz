"use client";

import React from "react";

export default function NumberStepper({
  value,
  onChange,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  inputClassName = "",
  className = "",
  disabled = false,
}) {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;

  function clamp(n) {
    return Math.max(min, Math.min(max, n));
  }

  function set(n) {
    if (disabled) return;
    onChange(clamp(n));
  }

  const decDisabled = disabled || num - step < min;
  const incDisabled = disabled || num + step > max;

  return (
    <div
      className={`flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white ${className}`}
    >
      <button
        type="button"
        aria-label="Decrease"
        className={`w-12 shrink-0 border-r border-slate-200 font-extrabold text-slate-900 transition ${
          decDisabled ? "opacity-40" : "hover:bg-slate-50 active:scale-[0.99]"
        }`}
        onClick={() => set(num - step)}
        disabled={decDisabled}
      >
        -
      </button>

      <input
        className={`w-full px-4 py-3 text-center text-black outline-none ${inputClassName}`}
        inputMode="numeric"
        pattern="[0-9]*"
        value={String(num)}
        onChange={(e) => {
          const next = Number(e.target.value);
          if (!Number.isFinite(next)) return;
          set(next);
        }}
        disabled={disabled}
      />

      <button
        type="button"
        aria-label="Increase"
        className={`w-12 shrink-0 border-l border-slate-200 font-extrabold text-slate-900 transition ${
          incDisabled ? "opacity-40" : "hover:bg-slate-50 active:scale-[0.99]"
        }`}
        onClick={() => set(num + step)}
        disabled={incDisabled}
      >
        +
      </button>
    </div>
  );
}

