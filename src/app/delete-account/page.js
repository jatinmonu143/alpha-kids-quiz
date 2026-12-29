import EmailVerification from "./email-verification";
import Link from "next/link";
import { cookies } from "next/headers";
import { DELETE_COOKIE, tokenEmail } from "@/lib/account-tokens";
import { deletionDetails, privacyEmail } from "@/lib/policies";
import DeleteForm from "./delete-form";

export const metadata = {
  title: "Delete account | AlphaKidsQuiz",
  robots: { index: false, follow: false },
};

export default async function DeleteAccount({ searchParams }) {
  const { error: failed } = await searchParams;
  const email = !failed && await tokenEmail((await cookies()).get(DELETE_COOKIE)?.value, "delete");
  return (
    <article className="mx-auto grid max-w-2xl gap-5">
      <header className="text-white">
        <p className="font-bold">AlphaKidsQuiz</p>
        <h1 className="text-3xl font-extrabold">Delete account</h1>
      </header>
      <div className="grid gap-5 rounded-2xl bg-white/95 p-6 leading-7 text-slate-800 shadow-lg">
        <p>Parents can withdraw consent and remove a child in the app under Teacher/Parent Portal → Child profiles. To remove your adult account or an older student account, verify its email and confirm the profile below. Removing a parent account also removes all its child profiles.</p>
        <section>
          <h2 className="font-extrabold text-indigo-900">Student</h2>
          <p>{deletionDetails.student}</p>
        </section>
        <section>
          <h2 className="font-extrabold text-indigo-900">Teacher or parent</h2>
          <p>{deletionDetails.educator}</p>
        </section>
        <p>Changes take effect immediately. Guest results, existing downloads and older anonymous scores stay separate. See our <Link href="/privacy" className="text-indigo-800 underline">Privacy Policy</Link> for retention details.</p>
        {failed && <p role="alert">Google verification was unsuccessful. Please try again.</p>}
        {email ? <DeleteForm key={email} email={email} /> : (
          <><EmailVerification /><a href="/api/auth/google/start?purpose=delete" className="rounded-xl bg-slate-900 p-3 text-center font-bold text-white">Verify with Google on the website</a></>
        )}
        {privacyEmail && <p>Need help with another email or a guest record? Contact <a className="break-all text-indigo-800 underline" href={`mailto:${privacyEmail}`}>{privacyEmail}</a>.</p>}
      </div>
    </article>
  );
}
