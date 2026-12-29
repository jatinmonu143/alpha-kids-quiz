// The website and native apps render the same public text.
export const privacyEmail = process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim() || "";
export const deletionDetails = {
  student: "Your student profile, sessions, stars, badges, quiz history, linked leaderboard scores and test reports will be deleted, including copies in educator dashboards.",
  educator: "All your managed child profiles and their saved records will be deleted. Your teacher or parent registration, personal access rules, usage records and sessions will be deleted. Tests stay available with a generic title and no creator email so students keep their reports. A school-wide access rule can still let you sign in again.",
};
export const policies = {
  privacy: {
    title: "Privacy Policy",
    sections: [
      ["For children and families", "AlphaKidsQuiz helps children practise with quizzes, stories and tests. Ask a parent or guardian before signing in or sharing information. Use a nickname for guest activities. Keep phone numbers, school details and addresses out of quiz names and test titles."],
      ["Playing without an account", "In the mobile app you can practise quizzes, stories and daily challenges as Guest without sending results. Joining a class test sends answers and a score to the test creator under the name Guest unless you use your profile."],
      ["Child profiles", "A verified parent or guardian can consent to a child profile in the mobile app. We assign an animal nickname, code and PIN. We keep a protected PIN hash, the parent link and the consent record. Children should never enter a real name or contact details. Parents can reset the PIN or delete a profile in Child profiles."],
      ["Adult accounts", "Teachers and parents provide their name, role, mobile number and email for approval. We use Resend to deliver one-time codes to the email entered by an adult. Google verifies existing website logins. Website accounts may store a name and email address."],
      ["Learning records", "We store attempts, subjects, dates, scores, stars and badges. Tests also store the name entered, answers and a copy of the questions. The test creator and administrators can see submitted reports, including guest reports. Signed-in students can see their own reports. The public leaderboard shows an animal alias for each score, subject, percentage and date."],
      ["Cookies and your device", "The website uses cookies for sessions and sign-in. The app keeps adult sessions in memory while the portal is open and stores child sessions in secure device storage. Quiz settings and personal bests can stay on your device. Clear site or app data to remove local copies. You control any PDF certificates you save or share."],
      ["Service providers", "Vercel hosts the website and API. Our database stores account and activity records. Hosting and rate limiting can process IP addresses and request details for reliability and abuse prevention. If enabled, Vercel analytics measures page visits, performance and learning events. Google handles website sign-in. YouTube receives device and playback information if an adult opens a video. External sites have their own privacy terms."],
      ["App reliability", "When crash reporting is enabled, the app can send the platform, type of problem and affected feature to our server. Reports contain no names, answers, error text or account details. Up to six reports can wait on your device for a later launch. Our server groups these reports and service errors into daily counts. It clears counts older than 30 days when new events arrive."],
      ["Safety reports", "You can report a question or story. We store a reason on the content for administrator review without a reporter name, contact details or written description."],
      ["AI tools", "Educator and admin generation tools send prompts and learning material to the configured AI service, which can include OpenRouter and its model providers, OpenAI or Google. Keep all personal details out of generation requests."],
      ["Retention and deletion", "We keep account records for your use until deletion. You can withdraw consent at any time by deleting a child profile. For accounts with an email, open Delete account, verify your email, select a profile and confirm. Deletion takes effect in the active database immediately. Your external email account remains active. Backups and security logs can remain until the provider’s retention period ends."],
      ["Student profiles", deletionDetails.student],
      ["Teacher and parent profiles", deletionDetails.educator],
      ["Guest records and help", "Guest attempts and older anonymous scores cannot be matched to an account by name. For a guest test, ask the test creator for help identifying the report. For access, corrections, consent changes or other privacy requests, contact the administrator with a parent or guardian. Never send passwords or sign-in codes."],
    ],
  },
  terms: {
    title: "Terms and Conditions",
    sections: [
      ["Using AlphaKidsQuiz", "Use the app for learning, practice and classroom feedback. Children should use it with guidance and permission from a parent or guardian. Adults should review the Privacy Policy with the child before sign-in."],
      ["Account safety", "Use your own account and keep sign-in details private. Sign out on shared devices. Use a nickname when playing as a guest. Do not impersonate someone else or try to access another person’s data."],
      ["Teachers and parents", "Register using accurate details and use reports only for learners you are authorized to support. Share test codes privately. Keep student information out of titles, AI prompts and question content. Only contribute material you have permission to use."],
      ["Practice and assessment", "Answer independently and avoid sharing keys or manipulating scores. Practice questions can also appear on tests. Review AI-generated material before using it with children. Scores and certificates are for learning and do not confer an academic qualification."],
      ["Outside services", "Website sign-in, YouTube videos and external resources have their own terms. Adults should review linked content before children use it."],
      ["Leaving the service", "You can stop using AlphaKidsQuiz at any time. Delete account lets you remove a student or educator profile. See the Privacy Policy for details on what remains."],
    ],
  },
};
