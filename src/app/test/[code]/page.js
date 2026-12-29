import { Suspense } from "react";
import TestClient from "./test-client";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
  title: "Take Test | AI Kids Quiz Learning",
  description: "Attempt a teacher test using your access code and submit your answers.",
  keywords: ["take test", "student test", "access code", "MCQ"],
};

export default function TestPage() {
  return (
    <Suspense fallback={<div className="text-white font-extrabold text-2xl">Loading test...</div>}>
      <TestClient />
    </Suspense>
  );
}
