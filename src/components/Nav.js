"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [student, setStudent] = useState(null);
  const [educator, setEducator] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const [educatorOpen, setEducatorOpen] = useState(false);
  const educatorRef = useRef(null);
  const studentLabel = String(student?.name || "Student").trim();
  const educatorLabel = (() => {
    const name = String(educator?.name || "").trim();
    if (name) return name;
    if (educator?.role === "teacher") return "Teacher";
    if (educator?.role === "parent") return "Parent";
    return "Educator";
  })();

  useEffect(() => {
    let mounted = true;
    const refresh = () => fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return;
        setStudent(data?.student || null);
      })
      .catch(() => {});
    refresh();
    window.addEventListener("account-changed", refresh);
    return () => {
      window.removeEventListener("account-changed", refresh);
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const refresh = () => fetch("/api/educator/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return;
        setEducator(data?.educator || null);
      })
      .catch(() => {});
    refresh();
    window.addEventListener("account-changed", refresh);
    return () => {
      window.removeEventListener("account-changed", refresh);
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!profileOpen && !educatorOpen) return undefined;
    function handleClick(event) {
      if (profileRef.current && profileRef.current.contains(event.target)) return;
      if (educatorRef.current && educatorRef.current.contains(event.target)) return;
      setProfileOpen(false);
      setEducatorOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [profileOpen, educatorOpen]);

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (_) {}
    window.location.href = "/";
  }

  async function logoutEducator() {
    try {
      await fetch("/api/educator/logout", { method: "POST" });
    } catch (_) {}
    window.location.href = "/";
  }

  return (
    <header className="border-b border-white/25 bg-white/20 backdrop-blur">
      <nav className="w-full">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-lg border border-white/25 bg-white/10 p-2 text-white transition hover:bg-white/20 md:hidden"
              aria-controls="mobile-nav"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              <span className="sr-only">Toggle menu</span>
              <svg
                className="h-6 w-6"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                fill="none"
                viewBox="0 0 24 24"
              >
                <path
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="2"
                  d={open ? "M6 6l12 12M18 6L6 18" : "M5 7h14M5 12h14M5 17h14"}
                />
              </svg>
            </button>
            <Link href="/" className="flex items-center gap-2 font-extrabold text-white">
              {/* <span className="text-2xl">🧠</span> */}
              <span className="text-lg tracking-tight">AlphaKidsQuiz</span>
            </Link>
          </div>
          <div className="hidden md:block">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/quiz">
                Play Quiz
              </Link>
              <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/comprehension">
                Comprehension
              </Link>
              <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/daily-challenge">
                Daily Challenge
              </Link>
              <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/test">
                Tests
              </Link>
              {/* <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/educator">
                Teacher/Parent
              </Link> */}
              <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/leaderboard">
                Leaderboard
              </Link>
              {/* {student ? (
                <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/dashboard">
                  Dashboard
                </Link>
              ) : null}
              {student ? (
                <button
                  type="button"
                  className="rounded-xl px-3 py-2 hover:bg-white/20"
                  onClick={logout}
                >
                  Logout
                </button>
              ) : (
                <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/login">
                  Login
                </Link>
              )} */}
              <Link className="rounded-xl px-3 py-2 hover:bg-white/20" href="/admin">
                Admin
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {student ? (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  className="flex flex-col items-center gap-0.5"
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  onClick={() => {
                    setProfileOpen((value) => !value);
                    setEducatorOpen(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setProfileOpen(false);
                  }}
                >
                  <Image
                    src="/icon/student.svg"
                    alt="student profile"
                    width={36}
                    height={36}
                    className=""
                  />
                  <span className="max-w-18 truncate text-[8px] uppercase text-white font-semibold">
                    {studentLabel}
                  </span>
                </button>
                {profileOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-44 rounded-xl border border-white/20 bg-slate-950/90 p-2 text-sm text-white shadow-xl backdrop-blur"
                  >
                    <Link
                      role="menuitem"
                      className="block rounded-lg px-3 py-2 hover:bg-white/10"
                      href="/dashboard"
                      onClick={() => setProfileOpen(false)}
                    >
                      Dashboard
                    </Link>
                    <button
                      role="menuitem"
                      type="button"
                      className="mt-1 w-full rounded-lg px-3 py-2 text-left hover:bg-white/10"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                    >
                      Logout
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <Link className="flex flex-col items-center gap-0.5" href="/login">
                <Image
                  src="/icon/student.svg"
                  alt="student login"
                  width={36}
                  height={36}
                  className=""
                />
                <span className="text-[8px] uppercase text-white font-semibold">Student</span>
              </Link>
            )}
            {educator ? (
              <div className="relative" ref={educatorRef}>
                <button
                  type="button"
                  className="flex flex-col items-center gap-0.5"
                  aria-haspopup="menu"
                  aria-expanded={educatorOpen}
                  onClick={() => {
                    setEducatorOpen((value) => !value);
                    setProfileOpen(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setEducatorOpen(false);
                  }}
                >
                  <Image
                    src="/icon/teacher.svg"
                    alt="educator profile"
                    width={36}
                    height={36}
                    className=""
                  />
                  <span className="max-w-18 truncate text-[8px] uppercase text-white font-semibold">
                    {educatorLabel}
                  </span>
                </button>
                {educatorOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-44 rounded-xl border border-white/20 bg-slate-950/90 p-2 text-sm text-white shadow-xl backdrop-blur"
                  >
                    <Link
                      role="menuitem"
                      className="block rounded-lg px-3 py-2 hover:bg-white/10"
                      href="/educator"
                      onClick={() => setEducatorOpen(false)}
                    >
                      Educator Portal
                    </Link>
                    <button
                      role="menuitem"
                      type="button"
                      className="mt-1 w-full rounded-lg px-3 py-2 text-left hover:bg-white/10"
                      onClick={() => {
                        setEducatorOpen(false);
                        logoutEducator();
                      }}
                    >
                      Logout
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <Link className="flex flex-col items-center gap-0.5" href="/educator">
                <Image
                  src="/icon/teacher.svg"
                  alt="educator login"
                  width={36}
                  height={36}
                  className=""
                />
                <span className="text-[8px] uppercase text-white font-semibold">Educator</span>
              </Link>
            )}
          </div>
          
        </div>

        <div
          id="mobile-nav"
          className={`${open ? "block" : "hidden"} md:hidden border-t border-white/20`}
        >
          <div className="mx-auto max-w-6xl px-4 py-3">
            <div className="grid gap-2 text-sm font-semibold text-white">
              <Link
                className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                href="/quiz"
                onClick={() => setOpen(false)}
              >
                Play Quiz
              </Link>
              <Link
                className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                href="/comprehension"
                onClick={() => setOpen(false)}
              >
                Comprehension
              </Link>
              <Link
                className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                href="/daily-challenge"
                onClick={() => setOpen(false)}
              >
                Daily Challenge
              </Link>
              <Link
                className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                href="/test"
                onClick={() => setOpen(false)}
              >
                Tests
              </Link>
              {/* <Link
                className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                href="/educator"
                onClick={() => setOpen(false)}
              >
                Teacher/Parent
              </Link> */}
              <Link
                className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                href="/leaderboard"
                onClick={() => setOpen(false)}
              >
                Leaderboard
              </Link>
              {/* {student ? (
                <Link
                  className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                  href="/dashboard"
                  onClick={() => setOpen(false)}
                >
                  Dashboard
                </Link>
              ) : null}
              {student ? (
                <button
                  type="button"
                  className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20 text-left"
                  onClick={() => {
                    setOpen(false);
                    logout();
                  }}
                >
                  Logout
                </button>
              ) : (
                <Link
                  className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                  href="/login"
                  onClick={() => setOpen(false)}
                >
                  Login
                </Link>
              )} */}
              <Link
                className="rounded-lg bg-white/10 px-4 py-3 hover:bg-white/20"
                href="/admin"
                onClick={() => setOpen(false)}
              >
                Admin
              </Link>
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
