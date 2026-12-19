import { redirect } from "next/navigation";
import NewTestClient from "@/app/admin/tests/new/test-new-client";
import { isEducatorRequest } from "@/lib/auth";

export const metadata = {
  title: "Create AI Test | Teacher/Parent | AI Kids Quiz Learning",
  description: "Generate questions with AI and create a new student test.",
  keywords: ["AI test", "create test", "teacher", "parent"],
};

export default async function EducatorNewAiTestPage() {
  if (!(await isEducatorRequest())) redirect("/educator/login");
  return (
    <NewTestClient
      defaultMode="ai"
      postUrl="/api/educator/tests"
      redirectBase="/educator/tests"
    />
  );
}
