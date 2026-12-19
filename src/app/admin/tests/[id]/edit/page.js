import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import EditTestClient from "./test-edit-client";

export const metadata = {
  title: "Edit Test | Admin | AI Kids Quiz Learning",
  description: "Edit a test title, settings, and included questions.",
  keywords: ["edit test", "admin", "test questions", "update test"],
};

export default async function EditTestPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <EditTestClient />;
}
