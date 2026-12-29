"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import confetti from "canvas-confetti";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import ProgressBar from "@/components/ProgressBar";
import { SUBJECTS, resultMessage } from "@/lib/game";
import { getQuestionOption } from "@/lib/question-fields";
import { bindAudioUnlock, playSound } from "@/lib/sound";
import { trackClientEvent } from "@/lib/analytics-client";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";
import Image from "next/image";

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

export default function QuizClient() {
  const params = useSearchParams();
  const presetSubject = params.get("subject") || "";
  const presetGrade = params.get("grade") || "";
  const initialSubject = presetSubject && presetSubject !== "Reading" ? presetSubject : "Math";

  const [stage, setStage] = useState("start"); // start | play | result
  const [playerName, setPlayerName] = useState("");
  const [subject, setSubject] = useState(initialSubject);
  const [questions, setQuestions] = useState([]);
  const [attempts, setAttempts] = useState([]); // [{ q, selected, correct }]
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const envQuestionCount = Number(process.env.NEXT_PUBLIC_QUIZ_QUESTION_COUNT || 10) || 10;
  const envTimerSeconds = Number(process.env.NEXT_PUBLIC_QUIZ_TIMER_SECONDS || 20) || 20;
  const envDefaultGrade = Number(process.env.NEXT_PUBLIC_DEFAULT_GRADE || 4) || 4;
  const defaultGoal = Math.max(1, Math.min(envQuestionCount, Math.round(envQuestionCount * 0.7)));

  const [seconds, setSeconds] = useState(envTimerSeconds);
  const [timerSeconds] = useState(envTimerSeconds);
  const [questionCount] = useState(envQuestionCount);
  const [goal, setGoal] = useState(defaultGoal);
  const [grade, setGrade] = useState(
    presetGrade ? Math.max(1, Math.min(12, Number(presetGrade))) : envDefaultGrade
  );
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [practiceMode, setPracticeMode] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [personalBest, setPersonalBest] = useState(null);
  const [isNewBest, setIsNewBest] = useState(false);

  const tickRef = useRef(null);

  const current = questions[idx];
  const total = questions.length || 0;
  const percent = total ? Math.round((score / total) * 100) : 0;
  const goalPct = goal ? Math.round((score / goal) * 100) : 0;
  const goalMet = score >= goal;

  const subjectMeta = useMemo(
    () => SUBJECTS.find((s) => s.id === subject) || SUBJECTS[0],
    [subject]
  );

  const quizSubjects = useMemo(() => SUBJECTS.filter((s) => s.id !== "Reading"), []);

  function handleSubjectSelect(nextSubject) {
    setSubject(nextSubject);
    trackClientEvent(ANALYTICS_EVENTS.QUIZ_SUBJECT_SELECTED, {
      subject: nextSubject,
      grade,
      goal,
      question_count: questionCount,
    });
  }

  function handleGradeChange(nextGrade) {
    setGrade(nextGrade);
    trackClientEvent(ANALYTICS_EVENTS.QUIZ_GRADE_SELECTED, {
      subject,
      grade: nextGrade,
      goal,
      question_count: questionCount,
    });
  }

  function handleGoalChange(nextGoal) {
    setGoal(nextGoal);
    trackClientEvent(ANALYTICS_EVENTS.QUIZ_GOAL_SELECTED, {
      subject,
      grade,
      goal: nextGoal,
      question_count: questionCount,
    });
  }

  useEffect(() => {
    if (presetSubject && presetSubject !== "Reading") setSubject(presetSubject);
  }, [presetSubject]);

  useEffect(() => {
    if (presetGrade) setGrade(Math.max(1, Math.min(12, Number(presetGrade))));
  }, [presetGrade]);

  useEffect(() => {
    try {
      if (!presetSubject) {
        const savedSubject = localStorage.getItem("quiz_subject");
        if (savedSubject) setSubject(savedSubject);
      }
      if (!presetGrade) {
        const savedGrade = localStorage.getItem("student_grade");
        if (savedGrade) {
          const nextGrade = Math.max(1, Math.min(12, Number(savedGrade)));
          if (Number.isFinite(nextGrade)) setGrade(nextGrade);
        }
      }
      const savedGoal = localStorage.getItem("quiz_goal");
      if (savedGoal) {
        const nextGoal = Math.max(1, Math.min(questionCount, Number(savedGoal)));
        if (Number.isFinite(nextGoal)) setGoal(nextGoal);
      }
    } catch (_) {}
  }, [presetSubject, presetGrade, questionCount]);

  useEffect(() => {
    try {
      localStorage.setItem("quiz_subject", subject);
    } catch (_) {}
  }, [subject]);

  useEffect(() => {
    try {
      localStorage.setItem("student_grade", String(grade));
    } catch (_) {}
  }, [grade]);

  useEffect(() => {
    try {
      const clamped = Math.max(1, Math.min(questionCount, Number(goal) || 1));
      if (clamped !== goal) setGoal(clamped);
      localStorage.setItem("quiz_goal", String(clamped));
    } catch (_) {}
  }, [goal, questionCount]);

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

  // Timer and question count are configured via NEXT_PUBLIC env vars.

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
    tickRef.current = setInterval(() => {
      setSeconds((s) => s - 1);
    }, 1000);
    return () => clearInterval(tickRef.current);
  }, [stage, idx, timerSeconds]);

  useEffect(() => {
    if (stage !== "result") {
      setIsNewBest(false);
      return;
    }
    if (practiceMode) return;
    try {
      const key = `quiz_best_${subject}_${grade}`;
      const stored = Number(localStorage.getItem(key) || 0);
      const nextBest = Number.isFinite(stored) ? stored : 0;
      setPersonalBest(nextBest);
      if (percent > nextBest) {
        localStorage.setItem(key, String(percent));
        setPersonalBest(percent);
        setIsNewBest(true);
      }
    } catch (_) {}
  }, [stage, practiceMode, percent, subject, grade]);

  useEffect(() => {
    if (stage !== "play") return;
    if (seconds > 0) return;
    clearInterval(tickRef.current);
    if (!locked) {
      setLocked(true);
      trackClientEvent(ANALYTICS_EVENTS.QUIZ_ANSWERED, {
        subject,
        grade,
        question_id: current?.id ? String(current.id) : undefined,
        question_index: idx + 1,
        question_count: total,
        selected_option: "",
        correct: false,
        answer_source: "timeout",
        time_remaining: 0,
        practice_mode: practiceMode,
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
      // Record as an unanswered attempt before moving on.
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

  async function startQuiz() {
    setErr("");
    if (!String(playerName || "").trim()) {
      setErr("Please enter your name.");
      return;
    }
    setPracticeMode(false);
    setFeedback(null);
    setIsNewBest(false);
    setLoading(true);
    playSound("/sounds/click.mp3");
    try {
      const res = await fetch(
        `/api/quiz/questions?subject=${encodeURIComponent(subject)}&limit=${encodeURIComponent(
          String(questionCount)
        )}&grade=${encodeURIComponent(String(grade))}`
      );
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch (_) {
        data = { error: raw || "Failed to load questions" };
      }
      if (!res.ok) throw new Error(data?.error || "Failed to load questions");
      const nextQuestions = data.questions || [];
      setQuestions(nextQuestions);
      setAttempts([]);
      setIdx(0);
      setScore(0);
      trackClientEvent(ANALYTICS_EVENTS.QUIZ_STARTED, {
        subject,
        grade,
        goal,
        question_count: nextQuestions.length,
        timer_seconds: timerSeconds,
        practice_mode: false,
      });
      setStage("play");
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  function checkAnswer(choice) {
    if (locked) return;
    setLocked(true);
    setSelected(choice);
    const correct = (current?.correctAnswer || "").toUpperCase();
    const isCorrect = choice === correct;
    const correctLabel = optionLabel(current, correct);

    trackClientEvent(ANALYTICS_EVENTS.QUIZ_ANSWERED, {
      subject,
      grade,
      question_id: current?.id ? String(current.id) : undefined,
      question_index: idx + 1,
      question_count: total,
      selected_option: choice,
      correct: isCorrect,
      answer_source: "tap",
      time_remaining: seconds,
      practice_mode: practiceMode,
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
      confetti({
        particleCount: 90,
        spread: 70,
        origin: { y: 0.7 },
      });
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

    if (practiceMode) {
      trackClientEvent(ANALYTICS_EVENTS.QUIZ_PRACTICE_COMPLETED, {
        subject,
        grade,
        score,
        total,
        percent,
        wrong_question_count: questions.length - score,
      });
      return;
    }

    try {
      await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: playerName || "Player",
          subject,
          grade,
          goal,
          score,
          total,
          mode: "quiz",
        }),
      });
    } catch (_) {}
  }

  function reset() {
    trackClientEvent(ANALYTICS_EVENTS.QUIZ_RESTART_CLICKED, {
      subject,
      grade,
      goal,
      score,
      total,
      percent,
      practice_mode: practiceMode,
    });
    playSound("/sounds/click.mp3");
    setStage("start");
    setQuestions([]);
    setAttempts([]);
    setIdx(0);
    setScore(0);
    setSeconds(timerSeconds);
    setLocked(false);
    setSelected("");
    setPracticeMode(false);
    setFeedback(null);
  }

  function retryWrongOnes() {
    const wrong = (attempts || []).filter((a) => !a?.correct).map((a) => a?.q).filter(Boolean);
    if (!wrong.length) return;
    trackClientEvent(ANALYTICS_EVENTS.QUIZ_PRACTICE_STARTED, {
      subject,
      grade,
      goal,
      wrong_question_count: wrong.length,
    });
    playSound("/sounds/click.mp3");
    setPracticeMode(true);
    setQuestions(wrong);
    setAttempts([]);
    setIdx(0);
    setScore(0);
    setStage("play");
  }

  if (stage === "start") {
    return (
      <div className="mx-auto max-w-2xl grid gap-6">
        <div className="text-white">
          <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">Quiz Time!</h1>
          <p className="text-white/90 text-sm lg:text-lg">
            {questionCount} questions, {timerSeconds} seconds each. Get ⭐ stars for every correct answer.
          </p>
          <p className="text-white/80 text-xs lg:text-base mt-2">
            Pick your subject and grade, set a goal, and go. You’ll see a quick review at the end.
          </p>
        </div>

        <Card className="p-6">
          {err ? (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
              {err}
            </div>
          ) : null}

          <div className="grid gap-3">
            <label className="grid gap-1 text-sm font-semibold">
              Player Name
              <input
                className="rounded-lg bg-white text-slate-900 hover:bg-white/90 border border-white/30 px-4 py-3 outline-none text-lg"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Your name"
                required
              />
            </label>

	            <div className="grid gap-2">
	              <div className="text-sm font-semibold">Select Subject</div>
	              <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
	                {quizSubjects.map((s) => (
	                  <button
	                    key={s.id}
	                    type="button"
	                    onClick={() => handleSubjectSelect(s.id)}
	                    className={`rounded-lg border px-4 py-4 text-left transition ${
	                      subject === s.id
	                        ? "bg-white/60 text-black hover:bg-white/30 border border-white/20"
	                        : "bg-gray-700/10 text-white hover:bg-gray-700/20 border border-white/20"
	                    }`}
	                  >
                      <Image
                        src={s.icon}
                        alt={subject}
                        width={50}
                        height={50}
                        className="mx-auto"
                      />
	                    {/* <div className="text-3xl text-center">{s.icon}</div> */}
	                    <div className="mt-2 text-sm lg:text-lg font-bold text-center uppercase">{s.id}</div>
	                  </button>
	                ))}
	              </div>
	            </div>

            <label className="grid gap-1 text-sm font-semibold text-white">
              Class Grade
              <NumberStepper value={grade} onChange={handleGradeChange} min={1} max={12} />
            </label>

            <label className="grid gap-1 text-sm font-semibold text-white">
              Goal (correct answers)
              <NumberStepper value={goal} onChange={handleGoalChange} min={1} max={questionCount} />
              <span className="text-xs text-white/80">
                Hit your goal to earn a bonus cheer.
              </span>
            </label>

{/* 
            <button
              disabled={loading}
              onClick={startQuiz}
              class="bg-glossy-blue shadow-glossy-blue text-glossy-blue-foreground border-glossy-blue-border">
                <span class="absolute top-0 left-0 w-full h-full rounded opacity-50 filter blur-sm bg-gradient-to-br from-purple-600 to-blue-500"></span>
                <span class="h-full w-full inset-0 absolute mt-0.5 ml-0.5 bg-gradient-to-br filter group-active:opacity-0 rounded opacity-50 from-purple-600 to-blue-500"></span>
                <span class="absolute inset-0 w-full h-full transition-all duration-200 ease-out rounded shadow-xl bg-gradient-to-br filter group-active:opacity-0 group-hover:blur-sm from-purple-600 to-blue-500"></span>
                <span class="absolute inset-0 w-full h-full transition duration-200 ease-out rounded bg-gradient-to-br to-purple-600 from-blue-500"></span>
                <span class="relative">{loading ? "Loading..." : "Start"}</span>
            </button> */}
            <Button
              variant="primary"
              className="w-full"
              disabled={loading}
              onClick={startQuiz}
            >
              {loading ? "Loading..." : "Start"}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (stage === "result") {
    const msg = resultMessage(percent);
    return (
      <div className="mx-auto max-w-2xl grid gap-6">
        <div className="text-white">
          <h1 className="text-3xl md:text-4xl font-extrabold">Results</h1>
          <p className="text-white/90">
            {subjectMeta.icon} {subject} · Score: {score}/{total} ({percent}%)
            {practiceMode ? " · Practice Round" : ""}
          </p>
          {!practiceMode && personalBest !== null ? (
            <p className="text-white/80 text-sm mt-1">Personal best: {personalBest}%</p>
          ) : null}
        </div>

        <Card className="p-6">
          <div className="rounded-3xl bg-white/70 border border-white/60 p-6 text-center">
            <div className="text-5xl">🏆</div>
            <div className="mt-2 text-2xl font-extrabold text-black">{msg}</div>
            <div className="mt-1 text-slate-700">
              You earned <span className="font-extrabold">{score * 10}</span> stars!
            </div>
            {goalMet ? (
              <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                Goal achieved! 🎉
              </div>
            ) : (
              <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-700">
                Goal: {goal} correct
              </div>
            )}
            {isNewBest ? (
              <div className="mt-3 rounded-full bg-yellow-100 px-3 py-1 text-xs font-extrabold text-yellow-800">
                New personal best!
              </div>
            ) : null}
          </div>

          <div className="mt-4 flex flex-col gap-3 md:flex-row">
            <Button variant="candy" className="w-full" onClick={reset}>
              Play Again
            </Button>
            <Button
              variant="primary"
              className="w-full text-slate-900"
              disabled={!attempts.some((a) => !a?.correct)}
              onClick={retryWrongOnes}
            >
              Retry Wrong Ones
            </Button>
            <Button
              variant="primary"
              className="w-full text-slate-900"
              onClick={() => (window.location.href = "/leaderboard")}
            >
              Go to Leaderboard
            </Button>
          </div>

          {percent >= 80 ? (
            <div className="mt-4 rounded-3xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="font-extrabold text-black">Certificate unlocked!</div>
              <div className="text-sm text-emerald-700">
                Score above 80% to earn a Certificate of Achievement.
              </div>
              <div className="mt-3">
                <Button
                  variant="danger"
                  onClick={() => {
                    trackClientEvent(ANALYTICS_EVENTS.QUIZ_CERTIFICATE_DOWNLOADED, {
                      subject,
                      grade,
                      percent,
                    });
                    try {
                      sessionStorage.setItem("quiz-certificate", JSON.stringify({
                        name: playerName || "Player", subject, score: String(percent),
                        date: new Date().toISOString().slice(0, 10),
                      }));
                      window.location.href = "/certificate";
                    } catch {
                      window.alert("Allow session storage to open your certificate.");
                    }
                  }}
                >
                  Download Certificate PDF
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="p-6">
          <div className="text-xl font-extrabold text-white">Review</div>
          <div className="mt-3 grid gap-3">
            {(attempts.length ? attempts : []).map((a, i) => {
              const q = a?.q || {};
              const correctKey = String(q?.correctAnswer || "").toUpperCase();
              const selectedKey = String(a?.selected || "").toUpperCase();
              const isCorrect = Boolean(a?.correct);

              return (
                <div
                  key={`${q?.id || i}-${i}`}
                  className="rounded-xl border border-white/50 bg-white/60 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                        Question {i + 1}
                      </div>
                      <MathFieldDisplay
                        value={q?.question || ""}
                        mode={q?.questionMode}
                        className="mt-1 font-extrabold text-slate-900"
                        minHeight="2rem"
                        style={{ fontSize: "inherit", fontWeight: "inherit" }}
                      />
                    </div>
                    <div
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${
                        isCorrect ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {isCorrect ? "Correct" : "Wrong"}
                    </div>
                  </div>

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
            })}

            {!attempts.length ? (
              <div className="rounded-xl border border-white/50 bg-white/40 p-4 text-white/90">
                No attempt details to show.
              </div>
            ) : null}
          </div>
        </Card>
      </div>
    );
  }

  const progress = total ? Math.round(((idx + 1) / total) * 100) : 0;
  const timePct = timerSeconds ? Math.round((seconds / timerSeconds) * 100) : 0;

  return (
    <div className="mx-auto max-w-3xl grid gap-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between text-white">
        <div className="flex items-center gap-2 font-extrabold">
          <Image
            src={subjectMeta.icon}
            alt={subject}
            width={50}
            height={50}
          />
          {/* <span className="text-2xl">{subjectMeta.icon}</span> */}
          <span>{subject}</span>
          <span className="text-white/80 font-semibold">
            · Question {idx + 1}/{total}
          </span>
          {practiceMode ? (
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-extrabold uppercase">
              Practice
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-white/20 px-4 py-2 font-extrabold">
            ⭐ {score * 10}
          </div>
          <div className="rounded-full bg-white/20 px-4 py-2 font-extrabold">
            🎯 Goal {goal}
          </div>
          <div className="rounded-full bg-white/20 px-4 py-2 font-extrabold">
            ⏱️ {seconds}s
          </div>
        </div>
      </div>

      <ProgressBar value={progress} color="green" label="Question Progress" />
      <ProgressBar value={timePct} color="red" label="Time Left" />
      <ProgressBar value={goalPct} color={goalMet ? "green" : "yellow"} label={`Goal ${score}/${goal}`} />

      <Card className={`p-6 ${locked ? "" : "wobble"}`}>
        <MathFieldDisplay
          value={current?.question || ""}
          mode={current?.questionMode}
          className="text-base/6 md:text-2xl font-extrabold text-slate-900"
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
                className={`relative rounded-lg border px-4 py-4 text-left transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 ${tint}`}
              >
                <div className="text-[8px] px-2 py-0.5 rounded-full font-extrabold uppercase absolute -top-1.5 left-0 bg-black text-white">Option {key}</div>
                <MathFieldDisplay
                  value={label || ""}
                  mode={mode}
                  inline
                  className="pointer-events-none mt-1 select-none font-extrabold text-gray-900"
                  style={{ fontSize: "inherit", fontWeight: "inherit" }}
                />
              </button>
            );
          })}
        </div>

      </Card>

      <div className="flex justify-between">
        <Button variant="danger" className="text-slate-900" onClick={reset}>
          Exit
        </Button>
        <Button
          variant="primary"
          disabled={!locked}
          onClick={() => {
            playSound("/sounds/click.mp3");
            nextQuestion();
          }}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
