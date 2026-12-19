import Link from "next/link";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";
import Image from "next/image";
import JsonLd from "@/components/JsonLd";

export const metadata = {
  title: "Home | AI Kids Quiz Learning",
  description:
    "Start quizzes, try reading comprehension, take the daily challenge, join teacher tests, and track progress on the leaderboard.",
  keywords: [
    "kids learning",
    "kids quiz",
    "daily challenge",
    "reading comprehension",
    "tests",
    "leaderboard",
  ],
};

function HomeActionCard({ href, title, description, cta }) {
  return (
    <Link href={href} className="group">
      <Card className="h-full p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1">
            <div className="text-sm lg:text-lg font-extrabold">{title}</div>
            <div className="text-white/90 text-sm">{description}</div>
          </div>
          <div className="shrink-0 rounded-lg bg-white/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wide group-hover:bg-white/30">
            {cta}
          </div>
        </div>
      </Card>
    </Link>
  );
}

export default function Home() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  return (
    <div className="grid gap-4">
      <JsonLd
        id="schema-home"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Home | AI Kids Quiz Learning",
            url: `${baseUrl}/`,
            description:
              "Start quizzes, try reading comprehension, take the daily challenge, join teacher tests, and track progress on the leaderboard.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: "Home",
                item: `${baseUrl}/`,
              },
            ],
          },
        ]}
      />
      <div className="grid gap-3 text-white">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">
          Learn. Play. Level Up.
        </h1>
        <p className="text-white/90 text-sm lg:text-lg">
          A kid-friendly learning adventure with quizzes, reading comprehension, daily challenges, teacher-led tests, and a leaderboard to track your progress.
        </p>
        {/* <div className="flex flex-wrap gap-3">
          <Link href="/quiz">
            <Button variant="ghost">Start Quiz</Button>
          </Link>
          <Link href="/daily-challenge">
            <Button variant="ghost">Daily Challenge</Button>
          </Link>
          <Link href="/leaderboard">
            <Button variant="ghost">Leaderboard</Button>
          </Link>
        </div> */}
      </div>

      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        {SUBJECT_PICKER_OPTIONS.map((s) => (
          <Card key={s.id} className="p-5 text-center">
            <Image
              src={s.icon}
              alt={s.id}
              width={50}
              height={50}
              className="mx-auto"
            />
            <div className="mt-3 mb-3 text-smxl lg:text-xl font-extrabold text-center">{s.id}</div>
            {/* <p className="mt-1 text-sm/4 text-gray-50 text-center">
              Quick questions, big fun. Get stars for every correct answer!
            </p> */}
            <Link
              className="mt-4 w-auto mx-auto justify-center rounded-lg px-4 py-2.5 text-xs lg:text-sm font-semibold uppercase text-black bg-amber-400 shadow-[inset_4px_4px_8px_rgba(255,255,255,0.6),inset_-4px_-4px_8px_rgba(0,0,0,0.1)] relative before:content-[''] before:absolute before:top-2 before:left-2 before:w-5 before:h-5 before:bg-white/40 before:rounded-full before:blur-xs"
              href={`/quiz?subject=${encodeURIComponent(s.id)}`}
            >
              Play Now
            </Link>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* <HomeActionCard
          href="/quiz"
          title="Play Quiz"
          description="Pick a subject and earn stars for correct answers."
          cta="Play"
        /> */}
        <HomeActionCard
          href="/comprehension"
          title="Comprehension"
          description="Read short passages and answer questions to improve understanding."
          cta="Read"
        />
        <HomeActionCard
          href="/daily-challenge"
          title="Daily Challenge"
          description="A fresh challenge every day. Complete it to keep your streak!"
          cta="Today"
        />
        <HomeActionCard
          href="/test"
          title="Tests"
          description="Join a teacher test using an 8-digit code."
          cta="Join"
        />
        <HomeActionCard
          href="/leaderboard"
          title="Leaderboard"
          description="See the top players and try to reach the top 10."
          cta="Rank"
        />
      </div>

      <Card className="p-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xl font-extrabold">Teacher & Parent</div>
            <div className="text-gray-50 text-sm">
              Sign in with your approved Google account to create tests and view student progress.
            </div>
          </div>
          <Link href="/educator/login">
            <Button variant="primary">Teacher/Parent Login</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
