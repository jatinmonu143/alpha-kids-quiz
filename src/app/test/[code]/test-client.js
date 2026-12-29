"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import confetti from "canvas-confetti";
import Card from "@/components/Card";
import Button from "@/components/Button";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import { getQuestionOption } from "@/lib/question-fields";
import { resultMessage } from "@/lib/game";
import { trackClientEvent } from "@/lib/analytics-client";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export default function TestClient() {
  const { code } = useParams();
  const [playerName, setPlayerName] = useState("Student");
  const attempt = useRef("");
  const advancing = useRef(null);
  const saving = useRef(false);

  const timerSeconds = Number(process.env.NEXT_PUBLIC_QUIZ_TIMER_SECONDS || 20) || 20;
  const [seconds, setSeconds] = useState(timerSeconds);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [test, setTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [idx, setIdx] = useState(0);
  const [review, setReview] = useState([]);
  const [score, setScore] = useState(0);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState("");
  const [stage, setStage] = useState("loading");
  const answersRef = useRef({});
  const tickRef = useRef(null);

  const current = questions[idx];
  const total = questions.length || 0;
  const percent = total ? Math.round((score / total) * 100) : 0;

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/tests/${code}`);
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch (_) {
        data = { error: raw || "Failed" };
      }
      if (!res.ok) throw new Error(data?.error || "Failed to load test");
      let player = "Student";
      try {
        player = sessionStorage.getItem(`test-player-${code}`) || player;
        sessionStorage.removeItem(`test-player-${code}`);
      } catch { /* Use a neutral guest name if storage is blocked. */ }
      setPlayerName(player);
      attempt.current = Array.from(crypto.getRandomValues(new Uint8Array(16)),
        (byte) => byte.toString(16).padStart(2, "0")).join("");
      answersRef.current = {};
      setTest(data.test);
      const nextQuestions = data.questions || [];
      setQuestions(nextQuestions);
      setIdx(0);
      setScore(0);
      trackClientEvent(ANALYTICS_EVENTS.TEST_STARTED, {
        code_length: String(code || "").length,
        question_count: nextQuestions.length,
        timer_seconds: timerSeconds,
        player_name_present: player !== "Student",
      });
      setStage("play");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  useEffect(() => {
    return () => clearTimeout(advancing.current);
  }, []);

  useEffect(() => {
    if (stage !== "play") return;
    setSeconds(timerSeconds);
    setLocked(false);
    setSelected("");
    clearInterval(tickRef.current);
    tickRef.current = setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => clearInterval(tickRef.current);
  }, [idx, stage, timerSeconds]);

  useEffect(() => {
    if (stage !== "play") return;
    if (seconds > 0) return;
    clearInterval(tickRef.current);
    if (!locked) {
      setLocked(true);
      answersRef.current[current.id] = null;
      advancing.current = setTimeout(nextQuestion, 450);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, stage]);

  function checkAnswer(choice) {
    if (locked || seconds <= 0) return;
    clearInterval(tickRef.current);
    setLocked(true);
    setSelected(choice);
    answersRef.current[current.id] = choice;
    advancing.current = setTimeout(nextQuestion, 650);
  }

  async function nextQuestion() {
    clearTimeout(advancing.current);
    if (idx + 1 < total) {
      setIdx(idx + 1);
      return;
    }
    if (saving.current) return;
    saving.current = true;
    clearInterval(tickRef.current);
    setError("");
    setStage("saving");
    try {
      const res = await fetch(`/api/tests/${code}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: playerName, attemptId: attempt.current, answers: answersRef.current,
        }),
      });
      const result = await res.json();
      if (!res.ok || result.ok !== true || result.total !== total ||
          !Number.isInteger(result.score) || result.score < 0 || result.score > total) {
        throw new Error(result.error || "Could not confirm your score.");
      }
      setScore(result.score);
      setReview(Array.isArray(result.review) ? result.review : []);
      setStage("result");
      if (result.score / total >= 0.7) confetti({ particleCount: 90, spread: 70 });
    } catch (e) {
      setStage("retry");
      setError(e instanceof SyntaxError ? "Could not confirm your score." : e.message);
    } finally {
      saving.current = false;
    }
  }

  if (stage === "saving") return <Card className="p-6" role="status">Submitting your answers…</Card>;
  if (loading) {
    return <div className="text-white font-extrabold text-2xl">Loading test...</div>;
  }
  if (error) {
    return (
      <Card className="p-6">
        <div className="text-rose-700 font-extrabold">Error</div>
        <div role="alert">{error}</div>
        {stage === "retry" && <Button variant="dark" className="mt-4" onClick={nextQuestion}>Retry submission</Button>}
      </Card>
    );
  }

  if (stage === "result") {
    return (
      <div className="mx-auto max-w-2xl grid gap-6">
        <div className="text-white">
          <h1 className="text-3xl font-extrabold">Test Result</h1>
          <p className="text-white/90 text-sm">
            {test?.title} · {playerName}
          </p>
        </div>
        <Card className="p-6">
          <div className="rounded-lg bg-white/70 border border-white/60 p-6 text-center">
            <div className="text-5xl">🏁</div>
            <div className="mt-2 text-2xl font-extrabold">{resultMessage(percent)}</div>
            <div className="mt-1 text-slate-700">
              Score: <span className="font-extrabold">{score}</span>/{total} ({percent}%)
            </div>
          </div>
          <div className="mt-4">
            <Button variant="dark" className="w-full" onClick={() => (window.location.href = "/")}>
              Home
            </Button>
          </div>
        </Card>
        {review.length > 0 && <Card className="grid gap-3 p-6">
          <h2 className="text-xl font-extrabold">Review</h2>
          {review.map((question, index) => {
            const answer = answersRef.current[question.id];
            const correct = getQuestionOption(question, question.correctAnswer);
            return (
              <section key={question.id} className="grid gap-2 rounded-xl bg-white/90 p-4 text-slate-900">
                <h3 className="font-bold">Question {index + 1} · {answer === question.correctAnswer ? "Correct" : answer ? "Incorrect" : "Skipped"}</h3>
                <MathFieldDisplay value={question.question} mode={question.questionMode} />
                <p>Your choice {answer || "–"} · Correct choice {question.correctAnswer}</p>
                <MathFieldDisplay value={correct.value} mode={correct.mode} />
                {question.explanation && <MathFieldDisplay value={question.explanation} mode={question.explanationMode} />}
              </section>
            );
          })}
        </Card>}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl grid gap-4">
      <div className="text-white flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
        <div className="font-extrabold">
          {test?.title} · {test?.term}
        </div>
        <div className="rounded-full bg-white/20 px-4 py-2 font-extrabold">
          ⏱️ {seconds}s
        </div>
      </div>

      <Card className="p-6">
        <div className="text-sm font-bold text-white">
          Question {idx + 1}/{total} · Scored after submission
        </div>
        <MathFieldDisplay
          value={current?.question || ""}
          mode={current?.questionMode}
          className="mt-2 text-xl font-extrabold text-slate-900"
          minHeight="2.5rem"
          style={{ fontSize: "inherit", fontWeight: "inherit" }}
        />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {[
            ["A", getQuestionOption(current, "A")],
            ["B", getQuestionOption(current, "B")],
            ["C", getQuestionOption(current, "C")],
            ["D", getQuestionOption(current, "D")],
          ].map(([key, option]) => {
            const tint = locked && selected === key
              ? "border-indigo-600 bg-indigo-100"
              : "border-white/60 bg-white/60 hover:bg-white/80";
            return (
              <button
                key={key}
                disabled={locked}
                onClick={() => checkAnswer(key)}
                className={`relative rounded-lg border px-4 py-4 text-left transition active:scale-[0.99] ${tint}`}
              >
                <div className="text-[8px] px-2 py-0.5 rounded-full font-extrabold uppercase absolute -top-1.5 left-0 bg-black text-white">Option {key}</div>
                <MathFieldDisplay
                  value={option.value || ""}
                  mode={option.mode}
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
        <Button variant="ghost" className="text-slate-900" onClick={() => (window.location.href = "/test")}>
          Exit
        </Button>
        <Button variant="dark" disabled={!locked} onClick={nextQuestion}>
          Next
        </Button>
      </div>
    </div>
  );
}
