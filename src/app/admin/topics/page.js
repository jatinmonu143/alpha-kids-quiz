import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import TopicsClient from "./topics-client";

export const metadata = {
  title: "Topic Manager | Admin | AI Kids Quiz Learning",
  description: "Create and manage SEO topics for the question bank.",
  keywords: ["topics", "question bank", "seo", "admin"],
};

export default async function AdminTopicsPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <TopicsClient />;
}
