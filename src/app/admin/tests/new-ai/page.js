import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import NewTestClient from "../new/test-new-client";

export const metadata = {
  title: "Create AI Test | Admin | AI Kids Quiz Learning",
  description: "Generate questions with AI and create a new test.",
  keywords: ["AI test", "create test", "admin", "access code"],
};

export default async function NewAiTestPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <NewTestClient defaultMode="ai" />;
}
