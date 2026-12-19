"use client";

import { useEffect, useRef, useState } from "react";
import {
  QUESTION_FIELD_MODES,
  QUESTION_FIELD_MODE_LABELS,
  normalizeQuestionFieldMode,
  questionFieldModeLabel,
} from "@/lib/question-fields";
import MathFieldDisplay from "@/components/MathFieldDisplay";

let mathLivePromise;

function ensureMathLive() {
  if (!mathLivePromise) {
    mathLivePromise = import("mathlive").then((mod) => {
      mod.MathfieldElement.soundsDirectory = null;
      return mod;
    });
  }

  return mathLivePromise;
}

export default function MathFieldEditor({
  label,
  value,
  onChange,
  placeholder,
  helperText,
  className = "",
  minHeight = "7rem",
  mode = "text",
  onModeChange,
  allowedModes = [
    QUESTION_FIELD_MODES.TEXT,
    QUESTION_FIELD_MODES.INLINE,
    QUESTION_FIELD_MODES.BLOCK,
    QUESTION_FIELD_MODES.MIXED,
  ],
  modeLabels = QUESTION_FIELD_MODE_LABELS,
}) {
  const fieldRef = useRef(null);
  const mixedTextRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const [ready, setReady] = useState(false);
  const resolvedModeLabels = { ...QUESTION_FIELD_MODE_LABELS, ...(modeLabels || {}) };
  const normalizedMode = normalizeQuestionFieldMode(mode);
  const normalizedAllowedModes = Array.from(
    new Set(allowedModes.map((value) => normalizeQuestionFieldMode(value)))
  );
  const effectiveMode = normalizedAllowedModes.includes(normalizedMode)
    ? normalizedMode
    : normalizedAllowedModes[0] || QUESTION_FIELD_MODES.TEXT;
  const isFormula =
    effectiveMode === QUESTION_FIELD_MODES.INLINE ||
    effectiveMode === QUESTION_FIELD_MODES.BLOCK;
  const isMixed = effectiveMode === QUESTION_FIELD_MODES.MIXED;

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!onModeChange) return;
    if (!normalizedAllowedModes.length) return;
    if (normalizedAllowedModes.includes(normalizedMode)) return;

    onModeChange(effectiveMode);
  }, [effectiveMode, normalizedAllowedModes, normalizedMode, onModeChange]);

  useEffect(() => {
    if (!isFormula) return undefined;

    let cancelled = false;

    ensureMathLive().then(() => {
      if (cancelled) return;

      const el = fieldRef.current;
      if (!el) return;

      el.defaultMode = "math";
      el.smartMode = true;
      el.smartFence = true;
      el.mathVirtualKeyboardPolicy = "auto";
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [isFormula]);

  useEffect(() => {
    if (!isFormula || !ready) return;

    const el = fieldRef.current;
    if (!el) return;

    const nextValue = value ?? "";
    if ((el.value ?? "") !== nextValue) {
      el.setValue(nextValue, { silenceNotifications: true });
    }
  }, [isFormula, ready, value]);

  useEffect(() => {
    if (!isFormula) return undefined;

    const el = fieldRef.current;
    if (!el) return undefined;

    const handleInput = () => {
      onChangeRef.current?.(el.value ?? "");
    };

    el.addEventListener("input", handleInput);
    return () => {
      el.removeEventListener("input", handleInput);
    };
  }, [isFormula]);

  const textareaField = (
    <textarea
      ref={isMixed ? mixedTextRef : undefined}
      aria-label={label}
      placeholder={placeholder}
      value={value ?? ""}
      onChange={(e) => onChange?.(e.target.value)}
      className={`block w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-black outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-200 resize-y ${className}`}
      style={{ minHeight }}
    />
  );

  const mathField = (
    <math-field
      ref={fieldRef}
      aria-label={label}
      placeholder={placeholder}
      className={`block w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-black outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-200 ${className}`}
      style={{ minHeight }}
    />
  );

  const field = isFormula ? mathField : textareaField;

  function insertMixedSnippet(prefix, suffix, fallback = "") {
    if (!isMixed) return;
    const el = mixedTextRef.current;
    if (!el) return;

    const currentValue = String(value ?? "");
    const start = typeof el.selectionStart === "number" ? el.selectionStart : currentValue.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : currentValue.length;
    const selected = currentValue.slice(start, end);
    const replacement = selected || fallback;
    const nextValue =
      currentValue.slice(0, start) + prefix + replacement + suffix + currentValue.slice(end);

    onChange?.(nextValue);

    requestAnimationFrame(() => {
      const nextStart = start + prefix.length;
      const nextEnd = nextStart + replacement.length;
      el.focus();
      try {
        el.setSelectionRange(nextStart, nextEnd);
      } catch (_) {}
    });
  }

  const labelRow = (
    <span className="flex items-center justify-between gap-2">
      <span>{label}</span>
      {onModeChange ? (
        <select
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-700 outline-none"
          value={effectiveMode}
          onChange={(e) => {
            const nextMode = normalizeQuestionFieldMode(e.target.value);
            if (!normalizedAllowedModes.includes(nextMode)) return;
            onModeChange(nextMode);
          }}
          aria-label={`${label} mode`}
        >
          {normalizedAllowedModes.map((nextMode) => (
            <option key={nextMode} value={nextMode}>
              {questionFieldModeLabel(nextMode, resolvedModeLabels)}
            </option>
          ))}
        </select>
      ) : (
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
          {questionFieldModeLabel(effectiveMode, resolvedModeLabels)}
        </span>
      )}
    </span>
  );

  if (!label) return field;

  const mixedHint = isMixed
    ? "Use the buttons above or type \\(...\\) for inline formulas and $$...$$ for display formulas."
    : "";

  return (
    <label className="grid gap-1 text-sm font-semibold">
      {labelRow}
      {isMixed ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-700 transition hover:bg-slate-50"
            onClick={() => insertMixedSnippet("\\(", "\\)", "x^2")}
          >
            Inline Formula
          </button>
          <button
            type="button"
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-700 transition hover:bg-slate-50"
            onClick={() => insertMixedSnippet("$$\n", "\n$$", "x^2")}
          >
            Block Formula
          </button>
        </div>
      ) : null}
      {field}
      {isMixed ? (
        <div className="grid gap-2">
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
              Live Preview
            </div>
            <MathFieldDisplay
              value={value ?? ""}
              mode="mixed"
              className="mt-1 text-slate-900"
              minHeight="2rem"
              style={{ fontSize: "inherit", fontWeight: "inherit" }}
            />
          </div>
          {mixedHint ? <span className="text-xs font-medium text-slate-500">{mixedHint}</span> : null}
        </div>
      ) : null}
      {helperText ? <span className="text-xs font-medium text-slate-500">{helperText}</span> : null}
    </label>
  );
}
