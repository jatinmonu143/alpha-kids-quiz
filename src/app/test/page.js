import { Suspense } from "react";
import TestAccessClient from "./test-access-client";
import JsonLd from "@/components/JsonLd";

export const metadata = {
  title: "Join Test | AI Kids Quiz Learning",
  description: "Enter a teacher-provided 8-digit test code to start your test.",
  keywords: ["join test", "test code", "student test", "MCQ"],
};

export default function TestAccessPage() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  return (
    <Suspense fallback={<div className="text-white font-extrabold text-2xl">Loading...</div>}>
      <JsonLd
        id="schema-join-test"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Join Test | AI Kids Quiz Learning",
            url: `${baseUrl}/test`,
            description: "Enter a teacher-provided 8-digit test code to start your test.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              { "@type": "ListItem", position: 2, name: "Join Test", item: `${baseUrl}/test` },
            ],
          },
        ]}
      />
      <TestAccessClient />
    </Suspense>
  );
}
