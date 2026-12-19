import { redirect } from "next/navigation";
import { isEducatorRequest } from "@/lib/auth";
import RegisterClient from "./register-client";

export const metadata = {
  title: "Teacher/Parent Registration | AI Kids Quiz Learning",
  description: "Register your contact details to request teacher or parent access.",
  keywords: ["teacher registration", "parent registration", "educator signup"],
};

export default async function EducatorRegisterPage() {
  if (await isEducatorRequest()) redirect("/educator");
  return <RegisterClient />;
}
