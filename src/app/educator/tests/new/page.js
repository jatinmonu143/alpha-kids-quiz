import { redirect } from "next/navigation";
import NewTestClient from "@/app/admin/tests/new/test-new-client";
import { isEducatorRequest } from "@/lib/auth";

export const metadata = {
  title: "Create Test | Teacher/Parent | AI Kids Quiz Learning",
  description: "Create a student test using the question bank and optional AI generation.",
  keywords: ["create test", "teacher", "parent", "student tests"],
};

export default async function EducatorNewTestPage() {
  if (!(await isEducatorRequest())) redirect("/educator/login");
  return (
    <NewTestClient
      defaultMode="manual"
      postUrl="/api/educator/tests"
      redirectBase="/educator/tests"
    />
  );
}
