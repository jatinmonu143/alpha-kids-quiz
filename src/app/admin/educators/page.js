import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import EducatorsClient from "./educators-client";

export const metadata = {
  title: "Teacher/Parent Access | Admin | AI Kids Quiz Learning",
  description: "Manage educator allowlist and registration requests.",
  keywords: ["teacher access", "parent access", "allowlist", "registration", "admin"],
};

export default async function AdminEducatorsPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <EducatorsClient />;
}
