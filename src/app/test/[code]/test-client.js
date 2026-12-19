"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import confetti from "canvas-confetti";
import Card from "@/components/Card";
import Button from "@/components/Button";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import { getQuestionOption } from "@/lib/question-fields";
import { resultMessage } from "@/lib/game";
import { bindAudioUnlock, playSound } from "@/lib/sound";
import { trackClientEvent } from "@/lib/analytics-client";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export default function TestClient() {
  const { code } = useParams();
  const sp = useSearchParams();
  const playerName = sp.get("name") || "Student";

  const timerSeconds = Number(process.env.NEXT_PUBLIC_QUIZ_TIMER_SECONDS || 20) || 20;
  const [seconds, setSeconds] = useState(timerSeconds);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [test, setTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState("");
  const [stage, setStage] = useState("play"); // play | result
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
      setTest(data.test);
      const nextQuestions = data.questions || [];
      setQuestions(nextQuestions);
      setIdx(0);
      setScore(0);
      trackClientEvent(ANALYTICS_EVENTS.TEST_STARTED, {
        code_length: String(code || "").length,
        question_count: nextQuestions.length,
        timer_seconds: timerSeconds,
        player_name_present: Boolean(String(playerName || "").trim()),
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
    bindAudioUnlock();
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
      trackClientEvent(ANALYTICS_EVENTS.TEST_ANSWERED, {
        code_length: String(code || "").length,
        question_id: current?.id ? String(current.id) : undefined,
        question_index: idx + 1,
        question_count: total,
        selected_option: "",
        correct: false,
        answer_source: "timeout",
        time_remaining: 0,
      });
      setTimeout(nextQuestion, 450);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, stage]);

  function checkAnswer(choice) {
    if (locked) return;
    setLocked(true);
    setSelected(choice);
    answersRef.current[current.id] = choice;
    const correct = (current?.correctAnswer || "").toUpperCase();
    const isCorrect = choice === correct;
    trackClientEvent(ANALYTICS_EVENTS.TEST_ANSWERED, {
      code_length: String(code || "").length,
      question_id: current?.id ? String(current.id) : undefined,
      question_index: idx + 1,
      question_count: total,
      selected_option: choice,
      correct: isCorrect,
      answer_source: "tap",
      time_remaining: seconds,
    });
    if (isCorrect) {
      setScore((s) => s + 1);
      playSound("/sounds/correct.mp3");
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.7 } });
    } else {
      playSound("/sounds/wrong.mp3");
    }
    setTimeout(nextQuestion, 650);
  }

  async function nextQuestion() {
    if (idx + 1 < total) {
      setIdx((i) => i + 1);
      return;
    }

    clearInterval(tickRef.current);
    setStage("result");

    try {
      await fetch(`/api/tests/${code}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: playerName,
          score,
          total,
          answers: answersRef.current,
        }),
      });
    } catch (_) {}
  }

  if (loading) {
    return <div className="text-white font-extrabold text-2xl">Loading test...</div>;
  }
  if (error) {
    return (
      <Card className="p-6">
        <div className="text-rose-700 font-extrabold">Error</div>
        <div className="text-slate-700">{error}</div>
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
          Question {idx + 1}/{total}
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
