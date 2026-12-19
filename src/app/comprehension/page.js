import { Suspense } from "react";
import ComprehensionClient from "./comprehension-client";
import JsonLd from "@/components/JsonLd";
import { getCurrentStudent } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Comprehension | AI Kids Quiz Learning",
  description:
    "Practice reading comprehension with short passages and questions designed for kids.",
  keywords: ["reading comprehension", "reading practice", "kids learning", "passages"],
};

export default async function ComprehensionPage() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return (
    <Suspense fallback={<div className="text-white font-extrabold text-2xl">Loading...</div>}>
      <JsonLd
        id="schema-comprehension"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Comprehension | AI Kids Quiz Learning",
            url: `${baseUrl}/comprehension`,
            description:
              "Practice reading comprehension with short passages and questions designed for kids.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              {
                "@type": "ListItem",
                position: 2,
                name: "Comprehension",
                item: `${baseUrl}/comprehension`,
              },
            ],
          },
        ]}
      />
      <ComprehensionClient />
    </Suspense>
  );
}
