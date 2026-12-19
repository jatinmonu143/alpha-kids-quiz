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
        <SpeedInsights />
        <Analytics />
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
        <Nav />
        <main className="mx-auto max-w-6xl px-4 py-4 lg:py-8">{children}</main>
      </body>
    </html>
  );
}
