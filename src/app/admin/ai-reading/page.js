import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import AiReadingClient from "./reading-client";

export const metadata = {
  title: "AI Reading Generator | Admin | AI Kids Quiz Learning",
  description: "Generate reading passages and comprehension questions with AI.",
  keywords: ["AI reading", "reading passages", "comprehension", "admin"],
};

export default async function AiReadingPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <AiReadingClient />;
}
