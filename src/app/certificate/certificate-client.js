"use client";

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";

export default function CertificateClient() {
  const [certificate, setCertificate] = useState(null);
  useEffect(() => {
    try {
      setCertificate(JSON.parse(sessionStorage.getItem("quiz-certificate")) || false);
    } catch {
      setCertificate(false);
    }
  }, []);

  if (certificate === null) return null;
  if (!certificate) return <Card className="p-6">Complete a quiz to unlock a certificate on this device.</Card>;
  const { name, subject, score, date } = certificate;
  const safe = `${name}-${subject}-${date}`.replace(/[^a-z0-9-_]+/gi, "_");
  const filename = `Certificate-${safe}.pdf`;

  async function download() {
    // Lazy import to avoid prerender/build issues (jsPDF touches browser globals).
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, w, h, "F");

    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(6);
    doc.roundedRect(24, 24, w - 48, h - 48, 18, 18, "S");

    doc.setDrawColor(14, 165, 233);
    doc.setLineWidth(2);
    doc.circle(60, 60, 12, "S");
    doc.setDrawColor(244, 63, 94);
    doc.circle(w - 60, 60, 12, "S");
    doc.setDrawColor(234, 179, 8);
    doc.circle(60, h - 60, 12, "S");
    doc.setDrawColor(34, 197, 94);
    doc.circle(w - 60, h - 60, 12, "S");

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(34);
    doc.text("Certificate of Achievement", w / 2, 120, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(16);
    doc.text("This certificate is proudly presented to", w / 2, 170, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(40);
    doc.text(name, w / 2, 230, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(16);
    doc.text("for outstanding performance in", w / 2, 270, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(28);
    doc.text(subject, w / 2, 315, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(16);
    doc.text(`Score: ${score}%`, w / 2, 360, { align: "center" });
    doc.text(`Date: ${date}`, w / 2, 385, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("AI Kids Quiz Learning Platform", w / 2, h - 80, { align: "center" });

    doc.save(filename);
  }

  return (
    <div className="mx-auto max-w-2xl grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Your Certificate</h1>
        <p className="text-white/90">Download your Certificate of Achievement as a PDF.</p>
      </div>

      <Card className="p-6">
        <div className="rounded-3xl border border-white/60 bg-white/70 p-6 text-center">
          <div className="text-5xl">🎓</div>
          <div className="mt-2 text-2xl font-extrabold">Certificate of Achievement</div>
          <div className="mt-3 text-slate-700">
            <div>
              Student: <span className="font-extrabold">{name}</span>
            </div>
            <div>
              Subject: <span className="font-extrabold">{subject}</span>
            </div>
            <div>
              Score: <span className="font-extrabold">{score}%</span>
            </div>
            <div>
              Date: <span className="font-extrabold">{date}</span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 md:flex-row">
          <Button variant="candy" className="w-full" onClick={download}>
            Download Certificate PDF
          </Button>
          <Button
            variant="ghost"
            className="w-full text-slate-900"
            onClick={() => (window.location.href = "/quiz")}
          >
            Back to Quiz
          </Button>
        </div>
      </Card>
    </div>
  );
}

