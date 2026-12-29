# AlphaKidsQuiz for Android and iOS

Flutter runs the student activities, teacher and parent portal, test builder, timed tests, reports, dashboard, leaderboard and PDF certificates on Android and iOS. The app uses the same Next.js API and PostgreSQL database as the website. The admin dashboard, question and topic editors, AI quiz and reading generators, access approvals and test management all run in Flutter with the same admin session.

## Children-first store builds

Start with the [Phase 11 setup and release checklist](PHASE11.md). Children can play as guests or sign in with a parent-managed profile. Adults use one-time email codes. The Flutter app has no Google sign-in dependency. Existing Google accounts remain on the website.

## Phase 12 staging

Follow the [release runbook](../docs/production.md) to start `npm run stage:local` at the repository root. In another terminal run `flutter devices` from `mobile/` and substitute the appropriate device ID below.

```sh
# Android emulator
flutter run -d emulator-5554 --dart-define=APP_ENV=staging --dart-define=API_BASE_URL=http://10.0.2.2:3400 --dart-define=ENABLE_STORY_VIDEO=false

# iOS Simulator
flutter run -d "YOUR_SIMULATOR_ID" --dart-define=APP_ENV=staging --dart-define=API_BASE_URL=http://127.0.0.1:3400 --dart-define=ENABLE_STORY_VIDEO=false
```

For hosted staging, replace the local URL with the dedicated HTTPS preview origin. Look for the **STAGING** banner. Use dedicated simulators or test devices since the staging and store builds share the same application identifier. Production app links are ignored in staging. The client checks `/api/health` without credentials before contacting a hosted API and rejects redirects and mismatched environments.

Deploy the Phase 12 backend and verify its health response before distributing Flutter. Store builds default to the pinned production origin. Keep secrets out of all build arguments.

## Update the Next.js backend

Apply all migrations through the [child safety migration](../prisma/migrations/20261229000000_child_safety/migration.sql). Use the [backup and migration procedure](../docs/production.md#4-migrate-and-release) before deploying to Vercel. The build verifies migration history. For local development, point `PRISMA_DATABASE_URL` at your development database and run these commands at the repository root.

```sh
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Apply [the reports migration](../prisma/migrations/20261221000000_educator_reports/migration.sql) before serving the updated dashboard or tests. It adds nullable columns and indexes. Existing codes still work. Earlier tests have no verified creator, so they remain available through administration and are excluded from personal test lists. Earlier submissions and guest entries are never linked by matching names.

Keep `EDUCATOR_SESSION_SECRET` private and consistent across server instances. The new signed educator cookie expires after 12 hours. Existing educators must sign in again after upgrading. Allowlist changes take effect on the next authenticated request.

## Phase 9 privacy and accounts

Upgrade the backend and Flutter app together. Earlier app versions expect an answer key during test loading. Read the [deployment and privacy checklist](../README.md#phase-9-security-and-privacy) before migrating. The migration permanently removes old public names and changes how educator sessions are verified.

- **Privacy Policy** and **Terms and Conditions** on Home open native screens populated by `GET /api/policies`. A configured support address appears on both screens.
- **Delete account** works when signed out. Complete the adult check and verify by email. Select a legacy student or educator profile, type `DELETE` and confirm. Educator deletion includes managed children. To remove one child use **Child profiles** in the parent portal.
- **Leaderboard** uses an animal nickname for each score. Names still appear in private dashboards, authorized test reports and downloaded certificates.

## Develop

Use Flutter 3.50 with Dart 3.14 or a compatible newer SDK. For Android install the Android SDK. For iOS use Xcode with a Simulator runtime and Swift Package Manager.

```sh
cd mobile
flutter pub get
flutter devices
flutter run
```

With multiple devices connected, pass `-d <device-id>` to `flutter run`. Running without build arguments selects production at [AlphaKidsQuiz](https://alpha-kids-quiz.vercel.app). Set `API_BASE_URL` to the origin of the updated server, including the scheme and optional port. All pages and API calls use this origin.

To run against local Next.js, start `npm run dev` at the repository root. In another terminal run the applicable command from `mobile/`.

```sh
# Android emulator
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000

# iOS Simulator
flutter run --dart-define=API_BASE_URL=http://localhost:3000
```

Use HTTPS for real accounts and physical devices. Release builds require HTTPS. Keep the repository's environment files and all database, OAuth and AI secrets out of Flutter assets, build arguments and version control.

## Session and quiz behavior

- `POST /api/auth/profile` exchanges a ten-digit profile code and six-digit PIN for the standard 14-day session. Flutter keeps the session in secure storage scoped to the server origin. Logout uses `/api/auth/logout`. Guest practice uses no profile or saved progress.
- The server supplies `NEXT_PUBLIC_QUIZ_QUESTION_COUNT`, `NEXT_PUBLIC_QUIZ_TIMER_SECONDS` and `NEXT_PUBLIC_DEFAULT_GRADE`. The app remembers the last subject, grade and goal per student. Home subject links override the remembered subject.
- `GET /api/quiz/questions` returns the selected questions. If that set is empty, `suggest=1` requests alternative subject and grade combinations. The student chooses whether to switch. The goal is capped at the actual number of questions.
- A timeout counts as unanswered. When the app is backgrounded, only the visible question can time out. Returning from the background never silently consumes later questions.
- `POST /api/quiz/submit` verifies mobile answers against the database. Each round has a unique attempt ID, reused if the student retries a failed save. A transaction prevents duplicate awards. Personal bests stay on the device per student, subject and grade. Retrying missed questions is practice only.
- The app bundles the original home SVGs from `public/icon/`. Keep the subject list in `lib/features/quiz/quiz_models.dart` aligned with `SUBJECT_PICKER_OPTIONS` in `src/lib/game.js`.

## Reading, daily challenges and rewards

Store builds default to text-only stories. Debug builds enable the adult-gated video player. See the [video checklist](PHASE11.md#store-review).

- **Comprehension** lists the latest 20 stories for a grade through `/api/comprehension/list`. Choose a story or use **Start Random**. The app loads the text, optional YouTube video and questions from `/api/comprehension/passage`. The question timer starts when the student selects **Answer Questions**. Use the website's reading administration page to manage stories and video credits.
- **Watch Story** loads a privacy-enhanced YouTube embed after an adult check, when enabled. It uses the app identifier as the [WebView referrer](https://developers.google.com/youtube/terms/required-minimum-functionality#embedded-player-api-client-identity-and-credentials). Update the referrer in `lib/features/reading/story_video.dart` if the app identifier changes. A separate link opens YouTube if embedding is unavailable. Credit links require HTTPS.
- **Daily Challenge** loads the same five-question pool as the website from `/api/daily-challenge/today?mobile=1`. Only the selected grade's questions are played, with 20 seconds per question. Available grades vary by day. A saved attempt counts once per student across devices. The next challenge starts at midnight UTC. Streaks count consecutive days through today or yesterday. Daily bests compare score percentages across grades.
- **My Rewards** appears on the student dashboard. The dashboard and `GET /api/rewards` share the same level thresholds, daily records and badge progress. The existing badge definitions are in `prisma/seed.js`. Each correct answer earns 10 stars. A reading score of at least 80% unlocks Reading Hero when the badge is configured.
- Both `/api/comprehension/submit` and `/api/daily-challenge/submit` verify mobile answer IDs and choices against the selected activity. Retry a failed save on the results screen to reuse the attempt ID. Completed daily challenges show the saved score on later visits. The detailed answer review is available immediately after play.

## Student dashboard, leaderboard and certificates

- Tap the student avatar to sign in and open **Student Dashboard**. `GET /api/dashboard` uses the current session to load rewards, badge dates and the 20 most recent attempts. Tap the badge count to jump to badges. Pull down or tap refresh to reload the dashboard.
- **Leaderboard** is available without signing in. The app calls `GET /api/leaderboard` from home, dashboard, results or the completed challenge. It shares the web page's top 20 query, ordered by highest percentage and then newest submission.
- A saved standard quiz with a score of at least 80% unlocks a **Certificate of Achievement**. The submission response and dashboard history include the same saved name, subject, percentage and UTC quiz date. Reading, daily and practice rounds do not earn certificates.
- Choose **Download Certificate PDF** from results or **View Certificate** from an eligible recent attempt. Review the details and choose **Download Certificate PDF** to open the system save dialog. Flutter creates one landscape A4 page locally. Canceling leaves the preview available for another attempt.

## Teachers, parents and tests

- **Teacher/Parent Login** opens an adult check and **Adult sign-in**. Use the approved email and the verification code. **Register your details** submits a request for admin review. The server chooses the role from the active email or domain allowlist. Adult sessions are held in memory and discarded when returning home.
- **Create Test** supports the same term, title, subject, age, grade, difficulty and 5–100 question settings as the website. Choose the question bank, fill missing questions with AI, or generate the whole set. **AI Generate** goes straight to the last option. Next.js uses the configured server provider, including its fallback behavior, and tracks the limit of 100 generated questions per educator per UTC day. No AI keys go in the app.
- **My Tests** lists the latest 100 tests created by this educator email on mobile or web. Open a test to copy its eight-digit code, check the questions and refresh the results. The summary covers up to the latest 200 submissions. Tap a row to see the student's score, correct, incorrect and skipped answers, and explanations. Parents have the same access to their own tests as teachers. Verified parents can manage their own child profiles separately.
- **Tests** lets a student join with an eight-digit code. The app uses Guest or the assigned profile nickname. Students can play as guests or sign in first. The web and mobile players use the same `/api/tests/[code]` routes. The play response omits keys and explanations. Next.js grades the submitted answers, saves a snapshot and returns a score. Signed-in students can see their own review after submission. Guests see the score only. Both clients reuse the attempt ID when retrying. Public practice questions can overlap with a test, so use this for classroom feedback.
- **My Test Reports** in the student dashboard shows up to 20 submissions linked to the signed-in student. The report routes check the student session or test creator on the server. Tests do not change quiz stars, leaderboard standings or certificates.

## Admin dashboard and approvals

Phases 6 and 7 use the existing tables. Deploy the matching Next.js routes before using the new app. Apply the Phase 5 migration above if it is still pending.

1. Configure `ADMIN_USERNAME` and `ADMIN_PASSWORD` on the server. Set `ADMIN_SESSION_SECRET` to a private random value shared by all server instances. Admin and educator signing keys must be independent of each other and of the admin password. Keep these values out of Flutter and out of version control.
2. Open **Admin** in the home menu. Sign in with the server credentials. The app keeps the signed cookie in memory while the portal is open. The server enforces a 12-hour expiry. Only `/api/admin/` calls use it. The app discards the password after submission. Admins with older cookies need to sign in again. Choose **Logout Admin** before sharing the device.
3. **Manage Questions** searches the bank in pages of 15. Filter by subject, grade or difficulty. Add or edit a question, four options, the correct letter, an optional explanation and a matching topic. Formula fields show a live preview. Questions in tests and current or future daily challenges must be removed from those activities before deletion.
4. **Manage Topics** creates, updates, publishes or deletes topics. Deleting a topic keeps its questions. **Generate** saves 1–100 questions to the bank using the server's configured AI provider. The fallback switch allows built-in questions if the service runs out of quota or the server lacks a key. Review the saved set using **Review content**.
5. **Review Access** shows pending registrations, approved registrations and the allowlist. Approve the reviewed version to add the requested role and email address. An email code verifies mailbox access. Guardian verification is a separate step for individually approved parents. If the registration changed, refresh and review it again. Removing a registration only removes the application. Removing an access rule can revoke a grant. An active domain rule can still grant access, and an email rule takes priority. Confirm the domain carefully before granting access to every account at a school.

## AI Reading and test management

- **Admin → Manage Reading** searches passages by title. **AI Reading Passage Generator** sends the topic, grade, age, passage count (1–5) and questions per passage (3–5) to `POST /api/admin/ai/reading`. The server uses the same AI provider settings as the website. Keep provider keys on the server. Turn off fallback stories if only AI output is acceptable. A successful generation saves the batch for approval in **Review content**.
- **Add Passage** and **Edit** use `/api/admin/reading-passages`. Enter four choices and the correct letter on each numbered question tab. A video is optional. Supply its 11-character YouTube ID, creator credit and an HTTPS credit link. Removing the ID clears the credits on save.
- **Admin → Manage Tests** searches all tests by title, subject or access code. **Create AI Test** generates 5–100 questions. **Create Manual Test** lets you choose matching questions from the bank, reorder them and add your own. Question edits save to the shared bank immediately, including when you leave the test editor without saving the test.
- **View** shows the code for approved tests, question list and a link to results. **Edit** keeps the original creator and eight-digit code. **Results** shows the latest 200 submissions with average and best percentages for that set. Tap a student to open the saved answer review when available. Deleting a test removes its submissions and invalidates its code. The questions remain in the bank.
- The app uses the paginated `/api/admin/tests` and `/api/admin/reading-passages` lists. Results and submission details use the admin-only `/api/admin/tests/[id]/results` and `/api/admin/reports/[id]` routes.

## Phase 8 practice and math tools

Deploy the updated Next.js routes before connecting a production build. Phase 8 uses the existing database tables and AI settings.

- **Question Bank** is available from Home without signing in. Choose a subject, grade and topic to see ten questions per page, including answers and explanations. `GET /api/questions` uses the same listing rules as the website. To list a topic, publish it in **Admin → Manage Topics** and assign at least five approved questions to it in **Manage Questions**.
- **Back to Passage** pauses a reading quiz so students can reread the text or watch a video when enabled. **Resume Quiz** returns to the same question with a fresh timer and keeps earlier answers and points.
- **Admin → AI Math Generator** sends the age, grade, difficulty and count to `POST /api/admin/ai/math`. Choose Easy for addition and subtraction, Medium for multiplication and division or Hard for word problems. The server saves 1–100 questions together. Turn off **Allow fallback questions** to require AI output. Review the saved batch in **Review content**.
- In **Manage Questions**, choose mixed text and use **Inline Formula** or **Block Formula**. Place the cursor inside an existing expression to edit it. Formula-only fields use **Math keyboard**. Pick a template, fill each blank using **Next blank** or type LaTeX, then check the preview and tap **Apply**. Save the question to update the bank.

## Phase 10 release setup

Run these steps from `mobile/`. The app ID on both platforms is `com.alphakidsquiz.mobile`. Use a build number above the last published version in `pubspec.yaml` or pass `--build-number` when building. Keep all passwords, private keys and backend configuration outside the app and Git. Review the [server setup](../README.md#phase-10-operations) before connecting a release.

### Android

1. Use the existing Play upload key for this listing. Copy [key.properties.example](android/key.properties.example) to `android/key.properties` and run `chmod 600 android/key.properties`. Enter the actual path, alias and passwords. Relative paths resolve from `mobile/android/`. Keep an encrypted backup outside the repository.
2. Alternatively, supply `AKQ_ANDROID_STORE_FILE`, `AKQ_ANDROID_KEY_ALIAS`, `AKQ_ANDROID_STORE_PASSWORD` and `AKQ_ANDROID_KEY_PASSWORD` from a private build environment. Each variable overrides the corresponding file setting. Release builds reject missing settings and the default debug key.
3. Run `flutter build appbundle --release`. Verify with `jarsigner -verify build/app/outputs/bundle/release/app-release.aab` and compare `keytool -printcert -jarfile build/app/outputs/bundle/release/app-release.aab` with the upload certificate in Play Console. This builds locally. See [Flutter Android deployment](https://docs.flutter.dev/deployment/android).
4. For Play-distributed installs, use the **app signing certificate** in Play Console for App Links (SHA-256). The upload certificate can be different.

### iOS

1. Use a Mac with Xcode and a developer account that can sign this App ID. Copy [Signing.xcconfig.example](ios/Flutter/Signing.xcconfig.example) to `ios/Flutter/Signing.xcconfig`. Set `DEVELOPMENT_TEAM` to the ten-character team ID. The private file is ignored by Git.
2. Open `ios/Runner.xcworkspace`. Check the Runner bundle ID, enable **Associated Domains** for the App ID and ensure the signing account has access to an Apple Distribution certificate and a matching profile. Automatic signing is the default.
3. Run `./tool/build-ios-release.sh` to archive, verify the signed app and check for a new App Store IPA under `build/ios/ipa/`. The script does not upload it. To verify compilation alone, run `flutter build ios --release --no-codesign`. See [Flutter iOS deployment](https://docs.flutter.dev/deployment/ios).

### App Links and Universal Links

The release host is `alpha-kids-quiz.vercel.app`. Set these public identifiers in the backend environment before deploying.

| Variable | Expected value | JSON endpoint |
| --- | --- | --- |
| `ANDROID_APP_LINK_SHA256` | One or more comma-separated, colon-delimited SHA-256 certificate fingerprints | `/.well-known/assetlinks.json` |
| `APPLE_APP_ID_PREFIX` | The ten-character prefix of the signed application's App ID, often the team ID | `/.well-known/apple-app-site-association` |

Missing or invalid values yield no associations. Check that both paths return HTTP 200 JSON directly over HTTPS with the expected identifiers. Follow [Android App Links](https://developer.android.com/training/app-links/configure-assetlinks) and [Apple associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains) for domain verification. A custom host requires matching changes in `AndroidManifest.xml`, `Runner.entitlements`, `lib/core/app_links.dart` and the API origin.

After domain verification, install the signed builds and tap links from another app with AlphaKidsQuiz closed and already running. Use **Copy test link** in test details. `/test/12345678` should prefill the code, leaving the student to start the test. Also check `/test`, `/questions`, a published subject/grade/topic URL and `/leaderboard`. Only supported HTTPS destinations are accepted. Query parameters cannot supply student names or start attempts.

### Crash reporting and monitoring

Reports are off by default. After review, set `ENABLE_CRASH_REPORTS=true` on the server and add `--dart-define=CRASH_REPORTING=true` to the Android or iOS build command. The app groups Flutter framework and uncaught errors by feature. Android 11+ uses previous process exit records and iOS uses MetricKit crash and hang diagnostics when the OS delivers them. Native reports may be delayed or unavailable.

Only platform, feature and event category are sent to the app's API origin. The app omits messages, stack traces, session cookies, identifiers and input. It deduplicates events, queues up to six locally and retries temporary failures on a later launch. **Admin → Service monitoring** shows the backend setting and seven-day counts. The counts estimate events. They cannot identify how many people were affected.

## Verify

From the repository root with Node 24, run `node --test tests/*.test.mjs`. Run the following from `mobile/`.

```sh
flutter analyze
flutter test
flutter build apk --debug
flutter build ios --simulator --debug
```

The automated tests use simulated first-party sign-in and isolated storage. The commands above make development builds. Complete the signed-device checks separately before distribution.
