import Link from "next/link";
import "mathlive/static.css";
import "./globals.css";
import Nav from "@/components/Nav";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import JsonLd from "@/components/JsonLd";

export const metadata = {
  title: "AI Kids Quiz Learning",
  description:
    "A kid-friendly learning platform with quizzes, reading comprehension, daily challenges, teacher-led tests, and a leaderboard.",
  keywords: [
    "kids quiz",
    "AI quiz",
    "learning app",
    "MCQ",
    "math quiz",
    "english quiz",
    "science quiz",
    "reading comprehension",
    "daily challenge",
    "leaderboard",
    "CBSE",
    "ICSE",
  ],
};

export default function RootLayout({ children }) {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  return (
    <html lang="en">
      <body className="antialiased bg-linear-to-b from-indigo-500 via-purple-500 to-pink-500 min-h-screen">
        {process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === "true" && <><SpeedInsights /><Analytics /></>}
        <JsonLd
          id="schema-website"
          data={{
            "@context": "https://schema.org",
            "@type": "SiteNavigationElement",
            name: "AI Kids Quiz Learning Navigation",
            url: baseUrl,
            hasPart: [
              {
                "@type": "SiteNavigationElement",
                name: "Play Quiz",
                url: `${baseUrl}/quiz`,
              },
              {
                "@type": "SiteNavigationElement",
                name: "Comprehension",
                url: `${baseUrl}/comprehension`,
              },
              {
                "@type": "SiteNavigationElement",
                name: "Daily Challenge",
                url: `${baseUrl}/daily-challenge`,
              },
              {
                "@type": "SiteNavigationElement",
                name: "Tests",
                url: `${baseUrl}/test`,
              },
              {
                "@type": "SiteNavigationElement",
                name: "Leaderboard",
                url: `${baseUrl}/leaderboard`,
              }
            ],
          }}
        />
        {process.env.APP_ENV === "staging" &&
          <div className="bg-amber-300 p-2 text-center text-sm font-bold text-slate-950">Staging · Use test data only</div>}
        <Nav />
        <main className="mx-auto max-w-6xl px-4 py-4 lg:py-8">{children}</main>
        <footer className="mx-auto flex flex-wrap justify-center gap-x-6 gap-y-3 px-4 py-7 text-sm font-semibold text-white underline underline-offset-4">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms and Conditions</Link>
          <Link href="/delete-account" prefetch={false}>Delete account</Link>
        </footer>
      </body>
    </html>
  );
}
