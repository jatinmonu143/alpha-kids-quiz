"use client";

import { useEffect, useRef, useState } from "react";
import { QUESTION_FIELD_MODES, normalizeQuestionFieldMode } from "@/lib/question-fields";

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

export default function MathFieldDisplay({
  value = "",
  className = "",
  inline = false,
  ariaLabel,
  minHeight = "1.5rem",
  style = {},
  mode = "text",
}) {
  const fieldRef = useRef(null);
  const mixedRef = useRef(null);
  const [ready, setReady] = useState(false);
  const normalizedMode = normalizeQuestionFieldMode(mode);
  const isInlineFormula = normalizedMode === QUESTION_FIELD_MODES.INLINE;
  const isBlockFormula = normalizedMode === QUESTION_FIELD_MODES.BLOCK;
  const isFormula = isInlineFormula || isBlockFormula;
  const isMixed = normalizedMode === QUESTION_FIELD_MODES.MIXED;

  useEffect(() => {
    if (!isFormula) return undefined;

    let cancelled = false;

    ensureMathLive().then(() => {
      if (cancelled) return;

      const el = fieldRef.current;
      if (!el) return;

      el.readOnly = true;
      el.defaultMode = "text";
      el.smartMode = true;
      el.smartFence = true;
      el.mathVirtualKeyboardPolicy = "manual";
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
    if (!isMixed) return undefined;

    let cancelled = false;

    ensureMathLive().then((mod) => {
      if (cancelled) return;

      const el = mixedRef.current;
      if (!el) return;

      el.textContent = value ?? "";
      mod.renderMathInElement(el);
    });

    return () => {
      cancelled = true;
    };
  }, [isMixed, value]);

  if (!isFormula && !isMixed) {
    const Tag = inline ? "span" : "div";
    return (
      <Tag
        aria-label={ariaLabel}
        className={`${inline ? "" : "block w-full"} whitespace-pre-wrap break-words ${className}`.trim()}
        style={{
          display: inline ? "inline" : "block",
          width: inline ? "auto" : "100%",
          minHeight: inline ? undefined : minHeight,
          verticalAlign: inline ? "baseline" : undefined,
          overflowWrap: "anywhere",
          ...style,
        }}
      >
        {value ?? ""}
      </Tag>
    );
  }

  if (isMixed) {
    const Tag = inline ? "span" : "div";
    return (
      <Tag
        ref={mixedRef}
        aria-label={ariaLabel}
        suppressHydrationWarning
        className={`${inline ? "" : "block w-full"} whitespace-pre-wrap break-words ${className}`.trim()}
        style={{
          display: inline ? "inline" : "block",
          width: inline ? "auto" : "100%",
          minHeight: inline ? undefined : minHeight,
          verticalAlign: inline ? "baseline" : undefined,
          overflowWrap: "anywhere",
          ...style,
        }}
      />
    );
  }

  return (
    <math-field
      ref={fieldRef}
      aria-label={ariaLabel}
      tabIndex={inline ? -1 : undefined}
      suppressHydrationWarning
      className={`mathlive-display bg-transparent ${inline && isInlineFormula ? "inline-block" : "block"} ${className}`}
      style={{
        display: inline && isInlineFormula ? "inline-block" : "block",
        width: inline && (isInlineFormula || isBlockFormula) ? "auto" : "100%",
        minHeight: inline ? undefined : minHeight,
        verticalAlign: inline && isInlineFormula ? "baseline" : undefined,
        ...style,
      }}
    >
      {value}
    </math-field>
  );
}
