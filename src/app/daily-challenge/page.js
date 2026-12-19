import { Suspense } from "react";
import DailyChallengeClient from "./daily-challenge-client";
import JsonLd from "@/components/JsonLd";
import { getCurrentStudent } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Daily Challenge | AI Kids Quiz Learning",
  description: "Play today’s daily challenge and come back tomorrow for a new one.",
  keywords: ["daily challenge", "kids quiz", "practice", "streak"],
};

export default async function DailyChallengePage() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return (
    <Suspense
      fallback={
        <div className="text-white font-semibold text-sm lg:text-lg h-96 flex flex-col justify-center">
          <div className="mx-auto text-center">Loading daily challenge...</div>
        </div>
      }
    >
      <JsonLd
        id="schema-daily-challenge"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Daily Challenge | AI Kids Quiz Learning",
            url: `${baseUrl}/daily-challenge`,
            description: "Play today’s daily challenge and come back tomorrow for a new one.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              {
                "@type": "ListItem",
                position: 2,
                name: "Daily Challenge",
                item: `${baseUrl}/daily-challenge`,
              },
            ],
          },
        ]}
      />
      <DailyChallengeClient />
    </Suspense>
  );
}
