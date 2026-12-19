import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import QuestionsClient from "./questions-client";

export const metadata = {
  title: "Admin Questions | AI Kids Quiz Learning",
  description: "Create, edit, and manage multiple-choice questions.",
  keywords: ["admin questions", "MCQ", "question bank", "manage quiz"],
};

export default async function AdminQuestionsPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <QuestionsClient />;
}
