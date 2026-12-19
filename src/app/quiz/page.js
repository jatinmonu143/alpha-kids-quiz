import { Suspense } from "react";
import QuizClient from "./quiz-client";
import JsonLd from "@/components/JsonLd";
import { getCurrentStudent } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Play Quiz | AI Kids Quiz Learning",
  description:
    "Choose a subject and play a timed quiz. Earn stars and improve with every question.",
  keywords: ["play quiz", "MCQ", "kids quiz", "learning game", "subject quiz"],
};

export default async function QuizPage() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return (
    <Suspense
      fallback={<div className="text-white font-semibold text-sm lg:text-lg h-96 flex flex-col justify-center">
        <div className="mx-auto text-center">
          <svg className="page-loader mx-auto mb-6">
            <circle cx="75" cy="75" r="20"></circle>
            <circle cx="75" cy="75" r="35"></circle>
            <circle cx="75" cy="75" r="50"></circle>
            <circle cx="75" cy="75" r="65"></circle>
          </svg>
          <span>Loading quiz...</span>
        </div>
      </div>}
    >
      <JsonLd
        id="schema-quiz"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Play Quiz | AI Kids Quiz Learning",
            url: `${baseUrl}/quiz`,
            description:
              "Choose a subject and play a timed quiz. Earn stars and improve with every question.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              { "@type": "ListItem", position: 2, name: "Play Quiz", item: `${baseUrl}/quiz` },
            ],
          },
        ]}
      />
      <QuizClient />
    </Suspense>
  );
}
