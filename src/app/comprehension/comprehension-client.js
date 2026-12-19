"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import { resultMessage } from "@/lib/game";
import { bindAudioUnlock, playSound } from "@/lib/sound";
import { trackClientEvent } from "@/lib/analytics-client";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

function safeJson(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return { error: raw || "Request failed" };
  }
}

export default function ComprehensionClient() {
  const timerSeconds = Number(process.env.NEXT_PUBLIC_QUIZ_TIMER_SECONDS || 20) || 20;

  const [stage, setStage] = useState("start"); // start | passage | quiz | result
  const [name, setName] = useState("Player");
  const [grade, setGrade] = useState(Number(process.env.NEXT_PUBLIC_DEFAULT_GRADE || 4) || 4);
  const subject = "Reading";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [passage, setPassage] = useState(null); // {id,title,passage,subject,grade,age,questions:[]}
  const [questions, setQuestions] = useState([]);
  const [passageTab, setPassageTab] = useState("text"); // text | video
  const [storyList, setStoryList] = useState([]);
  const [listBusy, setListBusy] = useState(false);

  const [idx, setIdx] = useState(0);
  const [seconds, setSeconds] = useState(timerSeconds);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState("");
  const [score, setScore] = useState(0);
  const answersRef = useRef({});
  const tickRef = useRef(null);

  const current = questions[idx];
  const total = questions.length || 0;
  const percent = total ? Math.round((score / total) * 100) : 0;

  useEffect(() => {
    let mounted = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return;
        const n = String(data?.student?.name || "").trim();
        if (!n) return;
        setName((prev) => (String(prev || "").trim() && prev !== "Player" ? prev : n));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    bindAudioUnlock();
  }, []);


  async function fetchPassage(passageId, source = passageId ? "story_list" : "random") {
    setLoading(true);
    setError("");
    try {
      const qp = new URLSearchParams();
      if (passageId) qp.set("id", String(passageId));
      if (subject) qp.set("subject", subject);
      if (grade) qp.set("grade", String(grade));
      const res = await fetch(`/api/comprehension/passage?${qp.toString()}`, { cache: "no-store" });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Failed to load passage");
      setPassage(data.passage);
      setQuestions(data.questions || []);
      setIdx(0);
      setScore(0);
      setLocked(false);
      setSelected("");
      answersRef.current = {};
      setPassageTab("text");
      setStage("passage");
      trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_STORY_SELECTED, {
        source,
        passage_id: data?.passage?.id ? String(data.passage.id) : undefined,
        grade,
        question_count: Array.isArray(data.questions) ? data.questions.length : 0,
        has_video: Boolean(data?.passage?.youtubeVideoId),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadStories() {
    setListBusy(true);
    setError("");
    try {
      const qp = new URLSearchParams();
      if (subject) qp.set("subject", subject);
      if (grade) qp.set("grade", String(grade));
      qp.set("take", "20");
      const res = await fetch(`/api/comprehension/list?${qp.toString()}`, { cache: "no-store" });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Failed to load stories");
      setStoryList(Array.isArray(data.passages) ? data.passages : []);
    } catch (e) {
      setError(e.message);
      setStoryList([]);
    } finally {
      setListBusy(false);
    }
  }

  useEffect(() => {
    if (stage !== "start") return;
    loadStories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, grade]);

  function startQuiz() {
    trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_STARTED, {
      passage_id: passage?.id ? String(passage.id) : undefined,
      grade,
      question_count: questions.length,
      has_video: Boolean(passage?.youtubeVideoId),
      view_mode: passageTab,
    });
    setStage("quiz");
  }

  useEffect(() => {
    if (stage !== "quiz") return;
    setSeconds(timerSeconds);
    setLocked(false);
    setSelected("");
    clearInterval(tickRef.current);
    tickRef.current = setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => clearInterval(tickRef.current);
  }, [idx, stage, timerSeconds]);

  useEffect(() => {
    if (stage !== "quiz") return;
    if (seconds > 0) return;
    clearInterval(tickRef.current);
    if (!locked) {
      setLocked(true);
      trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_ANSWERED, {
        passage_id: passage?.id ? String(passage.id) : undefined,
        grade,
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
    answersRef.current[current.id || String(idx)] = choice;

    const correct = String(current?.correctAnswer || "").toUpperCase();
    const isCorrect = choice === correct;
    trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_ANSWERED, {
      passage_id: passage?.id ? String(passage.id) : undefined,
      grade,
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
      await fetch("/api/comprehension/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          subject,
          grade,
          passageId: passage?.id,
          score,
          total,
          answers: answersRef.current,
        }),
      });
    } catch (_) {}
  }

  if (stage === "start") {
    return (
      <div className="mx-auto max-w-2xl grid gap-6">
        <div className="text-white">
          <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">📚 Comprehension Quiz</h1>
          <p className="text-white/90 text-sm lg:text-lg">Read a short passage and answer questions.</p>
        </div>

        <Card className="p-6">
          {error ? (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Your Name
              <input
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Grade
              <NumberStepper value={grade} onChange={setGrade} min={1} max={12} />
            </label>
          </div>

          <div className="mt-4">
            <div className="grid gap-2 md:grid-cols-2">
              <Button variant="dark" disabled={loading} onClick={() => fetchPassage("", "random")}>
                {loading ? "Loading..." : "Start Random"}
              </Button>
              <Button
                variant="ghost"
                className="text-slate-900"
                disabled={listBusy}
                onClick={loadStories}
              >
                {listBusy ? "Loading..." : "Refresh Stories"}
              </Button>
            </div>
          </div>
        </Card>

        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xl font-extrabold text-white">Passage Stories</div>
            <div className="text-white/90 text-sm">Pick one, then start the quiz.</div>
          </div>
        </div>

        <div className="grid gap-3">
          {storyList.length ? (
            storyList.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-white/60 bg-white/60 p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <div className="text-xs font-bold text-slate-700">
                    {s.subject} · Grade {s.grade} · Age {s.age}
                    {s.youtubeVideoId ? " · 🎬 Video" : ""}
                  </div>
                  <div className="mt-1 font-extrabold text-black">{s.title}</div>
                </div>
                <Button variant="dark" disabled={loading} onClick={() => fetchPassage(s.id, "story_list")}>
                  Start This Story
                </Button>
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white/40 p-6 text-slate-700">
              {listBusy
                ? "Loading stories..."
                : `No passages found for Reading Grade ${grade}. Add passages in Admin → AI Reading.`}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (stage === "passage") {
    const videoId = passage?.youtubeVideoId ? String(passage.youtubeVideoId).trim() : "";
    const hasVideo = Boolean(videoId);
    const credit = passage?.youtubeCredit ? String(passage.youtubeCredit).trim() : "";
    const creditUrl = passage?.youtubeCreditUrl ? String(passage.youtubeCreditUrl).trim() : "";
    return (
      <div className="mx-auto max-w-3xl grid gap-4">
        <div className="text-white">
          <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">Read The Passage</h1>
          <p className="text-white/90 text-sm lg:text-lg">
            {passage?.title} · {subject} · Grade {grade}
          </p>
        </div>

        {hasVideo ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_TAB_SELECTED, {
                  tab: "text",
                  passage_id: passage?.id ? String(passage.id) : undefined,
                  grade,
                  has_video: hasVideo,
                });
                setPassageTab("text");
              }}
              className={`flex-1 rounded-lg px-4 py-3 font-extrabold transition uppercase text-xs active:scale-[0.99] ${passageTab === "text"
                  ? "bg-slate-900 text-white"
                  : "bg-white/60 text-slate-900 hover:bg-white/80 border border-white/60"
                }`}
            >
              Read In Text
            </button>
            <button
              type="button"
              onClick={() => {
                trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_TAB_SELECTED, {
                  tab: "video",
                  passage_id: passage?.id ? String(passage.id) : undefined,
                  grade,
                  has_video: hasVideo,
                });
                setPassageTab("video");
              }}
              className={`flex-1 rounded-lg px-4 py-3 font-extrabold transition uppercase text-xs active:scale-[0.99] ${passageTab === "video"
                  ? "bg-slate-900 text-white"
                  : "bg-white/60 text-slate-900 hover:bg-white/80 border border-white/60"
                }`}
            >
              Watch Story
            </button>
          </div>
        ) : null}

        <div className="rounded-lg border border-white/60 bg-white/60">
          {passageTab === "video" && hasVideo ? (
            <>
              {/* If you prefer Next's component, you can use:
                    <YouTubeEmbed videoid="ogfYd705cRs" height={400} params="controls=0" />
                    import { YouTubeEmbed } from "next/third-parties/google"
                */}
              <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
                <iframe
                  className="h-full w-full"
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                    videoId
                  )}?controls=0&rel=0&modestbranding=1`}
                  title="YouTube story"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              {credit ? (
                <div className="my-2 px-2 text-xs text-slate-700">
                  Video credit:{" "}
                  {creditUrl ? (
                    <a className="font-bold underline" href={creditUrl} target="_blank" rel="noreferrer">
                      {credit}
                    </a>
                  ) : (
                    <span className="font-bold">{credit}</span>
                  )}
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="text-lg font-extrabold text-slate-900 px-6 pt-6">{passage?.title}</div>
              <div className="mt-3 whitespace-pre-wrap text-slate-900 leading-7  px-6">
                {passage?.passage}
              </div>
            </>
          )}
        </div>

        <div className="flex gap-2 md:flex-row md:justify-between">
          <Button
            variant="ghost"
            className="text-slate-900 w-full"
            onClick={() => {
              trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_CHANGE_OPTIONS_CLICKED, {
                passage_id: passage?.id ? String(passage.id) : undefined,
                grade,
              });
              setStage("start");
            }}
          >
            Change Options
          </Button>
          <Button variant="dark" className="w-full" onClick={startQuiz}>
            Answer Questions
          </Button>
        </div>
      </div>
    );
  }

  if (stage === "result") {
    return (
      <div className="mx-auto max-w-2xl grid gap-6">
        <div className="text-white">
          <h1 className="text-3xl font-extrabold">Comprehension Result</h1>
          <p className="text-white/90 text-sm">
            {passage?.title} · {name}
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
          <div className="mt-4 grid gap-2">
            <Button
              variant="dark"
              className="w-full"
              onClick={() => {
                trackClientEvent(ANALYTICS_EVENTS.COMPREHENSION_RESTART_CLICKED, {
                  passage_id: passage?.id ? String(passage.id) : undefined,
                  grade,
                  score,
                  total,
                  percent,
                });
                setStage("start");
              }}
            >
              Play Again
            </Button>
            <Button variant="ghost" className="w-full text-slate-900" onClick={() => (window.location.href = "/leaderboard")}>
              Go to Leaderboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // stage === "quiz"
  return (
    <div className="mx-auto max-w-3xl grid gap-4">
      <div className="text-white flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
        <div className="font-extrabold">{passage?.title}</div>
        <div className="rounded-full bg-white/20 px-4 py-2 font-extrabold">⏱️ {seconds}s</div>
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
            ["A", current?.optionA, current?.optionAMode],
            ["B", current?.optionB, current?.optionBMode],
            ["C", current?.optionC, current?.optionCMode],
            ["D", current?.optionD, current?.optionDMode],
          ].map(([key, label, mode]) => {
            const correct = String(current?.correctAnswer || "").toUpperCase();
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
                <div className="text-[8px] px-2 py-0.5 rounded-full font-extrabold uppercase absolute -top-1.5 left-0 bg-black text-white">
                  Option {key}
                </div>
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
        <Button variant="ghost" className="text-slate-900" onClick={() => setStage("passage")}>
          Back to Passage
        </Button>
        <Button variant="dark" disabled={!locked} onClick={nextQuestion}>
          Next
        </Button>
      </div>
    </div>
  );
}
