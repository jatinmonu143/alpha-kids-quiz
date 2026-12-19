"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import Card from "@/components/Card";
import Button from "@/components/Button";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import { resultMessage } from "@/lib/game";
import { getQuestionOption } from "@/lib/question-fields";
import NumberStepper from "@/components/NumberStepper";
import ProgressBar from "@/components/ProgressBar";
import { bindAudioUnlock, playSound } from "@/lib/sound";
import { trackClientEvent } from "@/lib/analytics-client";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

function timeToNextMidnight() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

function optionLabel(q, key) {
  return getQuestionOption(q, key).value;
}

function AnswerSnippet({ q, keyId, label, className = "" }) {
  const option = keyId ? getQuestionOption(q, keyId) : { value: "", mode: "text" };
  const resolvedLabel = label ?? option.value;
  const resolvedMode = option.mode;
  if (!keyId) return <span className={className}>—</span>;

  return (
    <span className={`inline-flex items-baseline gap-1 ${className}`}>
      <span>{keyId})</span>
      {resolvedLabel ? (
        <MathFieldDisplay
          inline
          value={resolvedLabel}
          mode={resolvedMode}
          className="pointer-events-none select-none"
          style={{ fontSize: "inherit", fontWeight: "inherit" }}
        />
      ) : null}
    </span>
  );
}

export default function DailyChallengeClient() {
  const timerSeconds = 20;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [grade, setGrade] = useState(4);
  const [setupError, setSetupError] = useState("");
  const [questions, setQuestions] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [seconds, setSeconds] = useState(timerSeconds);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState("");
  const [stage, setStage] = useState("setup"); // setup | play | result
  const [countdown, setCountdown] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [personalBest, setPersonalBest] = useState(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [streak, setStreak] = useState(0);
  const [justCompleted, setJustCompleted] = useState(false);

  const tickRef = useRef(null);
  const countdownRef = useRef(null);

  const current = questions[idx];
  const total = questions.length || 0;
  const percent = total ? Math.round((score / total) * 100) : 0;
  const progress = total ? Math.round(((idx + 1) / total) * 100) : 0;
  const timePct = timerSeconds ? Math.round((seconds / timerSeconds) * 100) : 0;

  useEffect(() => {
    let mounted = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return;
        const n = String(data?.student?.name || "").trim();
        if (!n) return;
        setPlayerName((prev) => (String(prev || "").trim() ? prev : n));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    bindAudioUnlock();
  }, []);

  useEffect(() => {
    try {
      const savedGrade = localStorage.getItem("student_grade");
      if (savedGrade) {
        const nextGrade = Math.max(1, Math.min(12, Number(savedGrade)));
        if (Number.isFinite(nextGrade)) setGrade(nextGrade);
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("student_grade", String(grade));
    } catch (_) {}
  }, [grade]);

  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem("daily_streak") || 0);
      if (Number.isFinite(stored)) setStreak(stored);
    } catch (_) {}
  }, []);

  async function load({ source = "initial" } = {}) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/daily-challenge/today");
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch (_) {
        data = { error: raw || "Failed to load" };
      }
      if (!res.ok) throw new Error(data?.error || "Failed to load");
      setAttempted(Boolean(data.attempted));
      setQuestions(data.questions || []);
      setAttempts([]);
      setFeedback(null);
      setIsNewBest(false);
      setJustCompleted(false);
      setStage(data.attempted ? "result" : "setup");
      setScore(Number(data.prevScore || 0));
      setIdx(0);
      const trackedGrade = (() => {
        try {
          const savedGrade = Number(localStorage.getItem("student_grade") || grade);
          return Number.isFinite(savedGrade) ? savedGrade : grade;
        } catch (_) {
          return grade;
        }
      })();
      trackClientEvent(ANALYTICS_EVENTS.DAILY_CHALLENGE_LOADED, {
        source,
        attempted: Boolean(data.attempted),
        grade: trackedGrade,
        question_count: Array.isArray(data.questions) ? data.questions.length : 0,
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load({ source: "initial" });
    countdownRef.current = setInterval(() => {
      setCountdown(timeToNextMidnight());
    }, 1000);
    return () => clearInterval(countdownRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage !== "play") return;
    setFeedback(null);
  }, [stage, idx]);

  useEffect(() => {
    if (stage !== "play") return;
    setSeconds(timerSeconds);
    setLocked(false);
    setSelected("");
    clearInterval(tickRef.current);
    tickRef.current = setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => clearInterval(tickRef.current);
  }, [stage, idx, timerSeconds]);

  useEffect(() => {
    if (stage !== "result") {
      setIsNewBest(false);
      return;
    }
    try {
      const bestKey = `daily_best_${grade}`;
      const stored = Number(localStorage.getItem(bestKey) || 0);
      const safeStored = Number.isFinite(stored) ? stored : 0;
      setPersonalBest(safeStored);
      if (justCompleted && percent > safeStored) {
        localStorage.setItem(bestKey, String(percent));
        setPersonalBest(percent);
        setIsNewBest(true);
      }
    } catch (_) {}
  }, [stage, justCompleted, percent, grade]);

  useEffect(() => {
    if (stage !== "result") return;
    try {
      const streakKey = "daily_streak";
      const lastKey = "daily_last_date";
      const storedStreak = Number(localStorage.getItem(streakKey) || 0);
      const lastDate = localStorage.getItem(lastKey);
      const today = new Date().toISOString().slice(0, 10);
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      let nextStreak = Number.isFinite(storedStreak) ? storedStreak : 0;

      if (justCompleted) {
        if (lastDate === today) {
          nextStreak = Math.max(1, nextStreak);
        } else if (lastDate === yesterday) {
          nextStreak = nextStreak + 1;
        } else {
          nextStreak = 1;
        }
        localStorage.setItem(streakKey, String(nextStreak));
        localStorage.setItem(lastKey, today);
      }

      setStreak(nextStreak);
    } catch (_) {}
  }, [stage, justCompleted]);

  useEffect(() => {
    if (stage !== "play") return;
    if (seconds > 0) return;
    clearInterval(tickRef.current);
    if (!locked) {
      setLocked(true);
      trackClientEvent(ANALYTICS_EVENTS.DAILY_CHALLENGE_ANSWERED, {
        grade,
        question_id: current?.id ? String(current.id) : undefined,
        question_index: idx + 1,
        question_count: total,
        selected_option: "",
        correct: false,
        answer_source: "timeout",
        time_remaining: 0,
      });
      const correctKey = (current?.correctAnswer || "").toUpperCase();
      const correctLabel = optionLabel(current, correctKey);
      setFeedback({
        tone: "bad",
        title: "Time’s up!",
        body: correctLabel ? "Correct answer:" : "Let’s try the next one.",
        answerKey: correctLabel ? correctKey : "",
        answerLabel: correctLabel,
        explanation: current?.explanation || "",
      });
      setAttempts((prev) => [
        ...prev,
        {
          q: current,
          selected: "",
          correct: false,
        },
      ]);
      setTimeout(nextQuestion, 900);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, stage]);

  function checkAnswer(choice) {
    if (locked) return;
    setLocked(true);
    setSelected(choice);
    const correct = (current?.correctAnswer || "").toUpperCase();
    const isCorrect = choice === correct;
    const correctLabel = optionLabel(current, correct);

    trackClientEvent(ANALYTICS_EVENTS.DAILY_CHALLENGE_ANSWERED, {
      grade,
      question_id: current?.id ? String(current.id) : undefined,
      question_index: idx + 1,
      question_count: total,
      selected_option: choice,
      correct: isCorrect,
      answer_source: "tap",
      time_remaining: seconds,
    });

    setAttempts((prev) => [
      ...prev,
      {
        q: current,
        selected: choice,
        correct: isCorrect,
      },
    ]);
    if (isCorrect) {
      setScore((s) => s + 1);
      playSound("/sounds/correct.mp3");
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.7 } });
    } else {
      playSound("/sounds/wrong.mp3");
    }
    setFeedback({
      tone: isCorrect ? "good" : "bad",
      title: isCorrect ? "Correct!" : "Not quite!",
      body: isCorrect ? "Nice work — keep going!" : correctLabel ? "Correct answer:" : "",
      answerKey: isCorrect || !correctLabel ? "" : correct,
      answerLabel: isCorrect ? "" : correctLabel,
      explanation: current?.explanation || "",
    });
    setTimeout(nextQuestion, 900);
  }

  async function nextQuestion() {
    if (idx + 1 < total) {
      setIdx((i) => i + 1);
      return;
    }

    clearInterval(tickRef.current);
    setStage("result");
    setJustCompleted(true);

    try {
      const res = await fetch("/api/daily-challenge/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score, total, grade, name: playerName || "Player" }),
      });
      await res.json().catch(() => ({}));
    } catch (_) {}
  }

  const hh = Math.floor(countdown / (1000 * 60 * 60));
  const mm = Math.floor((countdown % (1000 * 60 * 60)) / (1000 * 60));
  const ss = Math.floor((countdown % (1000 * 60)) / 1000);

  if (loading) {
    return (
      <div className="text-white font-semibold text-sm lg:text-lg h-96 flex flex-col justify-center">
        <div className="mx-auto text-center">
          <svg className="page-loader mx-auto mb-6">
            <circle cx="75" cy="75" r="20"></circle>
            <circle cx="75" cy="75" r="35"></circle>
            <circle cx="75" cy="75" r="50"></circle>
            <circle cx="75" cy="75" r="65"></circle>
          </svg>
          <span>Loading daily challenge...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="p-6">
        <div className="text-rose-700 font-extrabold">Error</div>
        <div className="text-slate-700">{error}</div>
        <div className="mt-4">
          <Button variant="dark" onClick={() => load({ source: "retry" })}>
            Try Again
          </Button>
        </div>
      </Card>
    );
  }

  if (stage === "result") {
    const hasAttempts = (attempts || []).length > 0;
    const wrongAttempts = (attempts || []).filter((a) => !a?.correct);
    return (
      <div className="mx-auto max-w-2xl grid gap-6">
        <div className="text-white">
          <h1 className="text-3xl font-extrabold">Daily Challenge</h1>
          <p className="text-white/90 mt-1">Your grade. Your daily challenge.</p>
          {streak ? (
            <p className="text-white/80 mt-1">🔥 Streak: {streak} day{streak === 1 ? "" : "s"}</p>
          ) : null}
          <p className="text-white/80 mt-1">
            Next challenge in {String(hh).padStart(2, "0")}:{String(mm).padStart(2, "0")}:
            {String(ss).padStart(2, "0")}
          </p>
        </div>
        <Card className="p-6">
          <div className="rounded-3xl bg-white/70 border border-white/60 p-6 text-center">
            <div className="text-5xl">🌟</div>
            <div className="mt-2 text-2xl font-extrabold">{resultMessage(percent)}</div>
            <div className="mt-1 text-slate-700">
              Score: <span className="font-extrabold">{score}</span>/{total} ({percent}%)
            </div>
            <div className="mt-1 text-slate-700">
              {attempted ? "You can play once per day." : "Great job! Come back tomorrow for a new one."}
            </div>
            {personalBest !== null ? (
              <div className="mt-2 text-slate-700 text-sm">
                Personal best: <span className="font-extrabold">{personalBest}%</span>
              </div>
            ) : null}
            {isNewBest ? (
              <div className="mt-2 inline-flex items-center rounded-full bg-yellow-100 px-3 py-1 text-xs font-extrabold text-yellow-800">
                New personal best!
              </div>
            ) : null}
          </div>
          <div className="mt-4 flex flex-col gap-3 md:flex-row">
            <Button
              variant="ghost"
              className="w-full text-slate-900"
              onClick={() => (window.location.href = "/leaderboard")}
            >
              Go to Leaderboard
            </Button>
            <Button variant="dark" className="w-full" onClick={() => load({ source: "refresh" })}>
              Refresh
            </Button>
          </div>
        </Card>

        <Card className="p-6">
          <div className="text-xl font-extrabold text-white">Review</div>
          <div className="mt-3 grid gap-3">
            {wrongAttempts.length ? (
              wrongAttempts.map((a, i) => {
                const q = a?.q || {};
                const correctKey = String(q?.correctAnswer || "").toUpperCase();
                const selectedKey = String(a?.selected || "").toUpperCase();
                return (
                  <div
                    key={`${q?.id || i}-${i}`}
                    className="rounded-xl border border-white/50 bg-white/60 p-4"
                  >
                    <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                      Missed Question {i + 1}
                    </div>
                    <MathFieldDisplay
                      value={q?.question || ""}
                      mode={q?.questionMode}
                      className="mt-1 font-extrabold text-slate-900"
                      minHeight="2rem"
                      style={{ fontSize: "inherit", fontWeight: "inherit" }}
                    />
                    <div className="mt-3 grid gap-1 text-sm font-semibold text-slate-900">
                      <div>
                        Your answer:{" "}
                        <span className="font-extrabold">
                          {selectedKey ? (
                            <AnswerSnippet q={q} keyId={selectedKey} className="text-slate-900" />
                          ) : (
                            "Unanswered"
                          )}
                        </span>
                      </div>
                      <div>
                        Correct answer:{" "}
                        <span className="font-extrabold">
                          {correctKey ? (
                            <AnswerSnippet q={q} keyId={correctKey} className="text-slate-900" />
                          ) : (
                            "—"
                          )}
                        </span>
                      </div>
                    </div>
                    {q?.explanation ? (
                      <div className="mt-3 rounded-lg border border-white/60 bg-white/70 p-3">
                        <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-900">
                          Explanation
                        </div>
                        <MathFieldDisplay
                          value={String(q.explanation)}
                          mode={q?.explanationMode}
                          className="mt-1 text-sm font-semibold text-slate-900"
                          minHeight="1.5rem"
                          style={{ fontSize: "inherit", fontWeight: "inherit" }}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })
            ) : (
              <div className="rounded-xl border border-white/50 bg-white/40 p-4 text-white/90">
                {hasAttempts ? "Perfect score! Nothing to review." : "Finish today’s challenge to see your review here."}
              </div>
            )}
          </div>
        </Card>
      </div>
    );
  }

  if (stage === "setup") {
    const canStart = String(playerName || "").trim() && grade;
    return (
      <div className="mx-auto max-w-2xl grid gap-6">
        <div className="text-white">
          <h1 className="text-3xl font-extrabold">Daily Challenge</h1>
          <p className="text-white/90 mt-1">Your grade. Your daily challenge.</p>
          {streak ? (
            <p className="text-white/80 mt-1">🔥 Streak: {streak} day{streak === 1 ? "" : "s"}</p>
          ) : null}
          <p className="text-white/80 mt-1">
            Next challenge in {String(hh).padStart(2, "0")}:{String(mm).padStart(2, "0")}:
            {String(ss).padStart(2, "0")}
          </p>
        </div>
        <Card className="p-6">
          {setupError ? (
            <div className="mb-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
              {setupError}
            </div>
          ) : null}
          <div className="grid gap-4">
            <div className="rounded-2xl border border-white/30 bg-white/10 px-4 py-3 text-sm text-white/90">
              5 quick questions, 20 seconds each. One try per day — make it count!
            </div>
            <label className="grid gap-1 text-sm font-semibold text-white">
              Player Name
              <input
                className="rounded-2xl border border-slate-200 bg-white text-black px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Your name"
                required
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold text-white">
              Grade
              <NumberStepper value={grade} onChange={setGrade} min={1} max={12} />
            </label>
            <Button
              variant="dark"
              disabled={!canStart}
              onClick={() => {
                if (!String(playerName || "").trim()) {
                  setSetupError("Please enter a player name.");
                  return;
                }
                if (!grade) {
                  setSetupError("Please select a grade.");
                  return;
                }
                const normalizedGrade = Number(grade);
                const gradeQuestions = (questions || []).filter(
                  (q) => Number(q?.grade) === normalizedGrade
                );
                if (!gradeQuestions.length) {
                  setSetupError(`No questions available for Grade ${normalizedGrade} yet. Try another grade.`);
                  return;
                }
                setSetupError("");
                setQuestions(gradeQuestions);
                setAttempts([]);
                setFeedback(null);
                setIsNewBest(false);
                setJustCompleted(false);
                setIdx(0);
                setScore(0);
                trackClientEvent(ANALYTICS_EVENTS.DAILY_CHALLENGE_STARTED, {
                  grade: normalizedGrade,
                  question_count: gradeQuestions.length,
                  player_name_present: Boolean(String(playerName || "").trim()),
                });
                setStage("play");
              }}
            >
              Start Daily Challenge
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl grid gap-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between text-white">
        <div>
          <div className="font-extrabold text-xl">🎯 Daily Challenge</div>
          <div className="text-white/80 text-sm">Your grade. Your daily challenge.</div>
        </div>
        <div className="rounded-full bg-white/20 px-4 py-2 font-extrabold">
          Next in {String(hh).padStart(2, "0")}:{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
        </div>
      </div>

      <ProgressBar value={progress} color="green" label="Question Progress" />
      <ProgressBar value={timePct} color="red" label="Time Left" />

      <Card className="p-6">
        <div className="flex items-center justify-between text-white">
          <div className="text-sm font-bold">
            Question {idx + 1}/{total}
          </div>
          <div className="text-sm font-extrabold">
            Grade {grade} · ⏱️ {seconds}s
          </div>
        </div>
        <MathFieldDisplay
          value={current?.question || ""}
          mode={current?.questionMode}
          className="mt-3 text-xl font-extrabold text-slate-900"
          minHeight="2.5rem"
          style={{ fontSize: "inherit", fontWeight: "inherit" }}
        />
        {feedback ? (
          <div
            role="status"
            aria-live="polite"
            className={`mt-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
              feedback.tone === "good"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <div className="font-extrabold">{feedback.title}</div>
            {feedback.body ? <div className="mt-1">{feedback.body}</div> : null}
            {feedback.answerLabel ? (
              <div className="mt-1">
                <AnswerSnippet
                  keyId={feedback.answerKey}
                  label={feedback.answerLabel}
                  className="text-slate-700"
                />
              </div>
            ) : null}
            {feedback.explanation ? (
              <MathFieldDisplay
                value={feedback.explanation}
                mode={current?.explanationMode}
                className="mt-2 text-xs font-semibold text-slate-700"
                minHeight="1.25rem"
                style={{ fontSize: "inherit", fontWeight: "inherit" }}
              />
            ) : null}
        </div>
      ) : null}
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {[
            ["A", current?.optionA, current?.optionAMode],
            ["B", current?.optionB, current?.optionBMode],
            ["C", current?.optionC, current?.optionCMode],
            ["D", current?.optionD, current?.optionDMode],
          ].map(([key, label, mode]) => {
            const correct = (current?.correctAnswer || "").toUpperCase();
            const isSelected = selected === key;
            const isCorrect = correct === key;
            const tint =
              locked && isCorrect
                ? "border-emerald-300 bg-emerald-50"
                : locked && isSelected && !isCorrect
                  ? "border-rose-300 bg-rose-50"
                  : "border-white/60 bg-white/60 hover:bg-white/80";

            return (
              <button
                key={key}
                disabled={locked}
                onClick={() => checkAnswer(key)}
                aria-pressed={selected === key}
                aria-label={`Option ${key}: ${label || ""}`}
                className={`rounded-lg border px-4 py-4 text-left transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 ${tint}`}
              >
                <div className="text-xs font-extrabold text-gray-900">Option {key}</div>
                <MathFieldDisplay
                  value={label || ""}
                  mode={mode}
                  inline
                  className="pointer-events-none mt-1 select-none font-extrabold text-black"
                  style={{ fontSize: "inherit", fontWeight: "inherit" }}
                />
              </button>
            );
          })}
        </div>
      </Card>

      <div className="flex justify-between">
        <Button variant="ghost" className="text-slate-900" onClick={() => (window.location.href = "/")}>
          Home
        </Button>
        <Button variant="dark" disabled={!locked} onClick={nextQuestion}>
          Next
        </Button>
      </div>
    </div>
  );
}
