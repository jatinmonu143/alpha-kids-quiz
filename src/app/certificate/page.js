import { Suspense } from "react";
import CertificateClient from "./certificate-client";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Certificate | AI Kids Quiz Learning",
  description:
    "Download a certificate of achievement when you score 80% or above in the quiz.",
  keywords: ["certificate", "achievement", "kids learning", "quiz results"],
};

export default function CertificatePage() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  return (
    <Suspense
      fallback={
        <div className="text-white font-extrabold text-2xl">Loading certificate...</div>
      }
    >
      <JsonLd
        id="schema-certificate"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Certificate | AI Kids Quiz Learning",
            url: `${baseUrl}/certificate`,
            description:
              "Download a certificate of achievement when you score 80% or above in the quiz.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              { "@type": "ListItem", position: 2, name: "Certificate", item: `${baseUrl}/certificate` },
            ],
          },
        ]}
      />
      <CertificateClient />
    </Suspense>
  );
}
