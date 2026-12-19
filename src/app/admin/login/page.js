import { Suspense } from "react";
import AdminLoginClient from "./login-client";

export const metadata = {
  title: "Admin Login | AI Kids Quiz Learning",
  description: "Login to the admin panel to manage content.",
  keywords: ["admin login", "admin", "manage content"],
};

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="text-white font-extrabold text-2xl">Loading...</div>}>
      <AdminLoginClient />
    </Suspense>
  );
}

