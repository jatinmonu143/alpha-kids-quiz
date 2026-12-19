import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import AiQuizGeneratorClient from "./quiz-generator-client";

export const metadata = {
  title: "AI Quiz Generator | Admin | AI Kids Quiz Learning",
  description: "Generate new multiple-choice questions with AI.",
  keywords: ["AI quiz generator", "admin", "MCQ generator", "question generation"],
};

export default async function AiQuizGeneratorPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <AiQuizGeneratorClient />;
}
