import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import ManualTestClient from "./manual-test-client";

export const metadata = {
  title: "Create Manual Test | Admin | AI Kids Quiz Learning",
  description: "Create a test from your question bank and generate missing questions if needed.",
  keywords: ["manual test", "question bank", "admin", "create test"],
};

export default async function NewManualTestPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <ManualTestClient />;
}
