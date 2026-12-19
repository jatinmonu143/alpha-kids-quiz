import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import AiMathClient from "./math-client";

export const metadata = {
  title: "AI Math Generator | Admin | AI Kids Quiz Learning",
  description: "Generate math questions by difficulty using AI.",
  keywords: ["AI math", "math generator", "admin", "question generation"],
};

export default async function AiMathPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <AiMathClient />;
}
