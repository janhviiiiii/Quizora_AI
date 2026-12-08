# Quizora AI

An AI-assisted, real-time quiz and assessment platform for classrooms. Teachers create quizzes by hand or generate them with Google Gemini, then host them as live sessions. Students join with a room code. Answers are graded automatically, the leaderboard updates live, and both roles get results and analytics.

Built as an MCA capstone project. It runs on **Android**, **web** and **iOS** from one Expo codebase.

## Features

**Teacher**
- Create, edit and manage multiple-choice quizzes.
- Generate quizzes with Gemini: topic, difficulty, subtopics and extra instructions. The AI's answers are cross-checked and doubtful questions are flagged for review before saving.
- Classrooms with join codes, and a student roster.
- Live sessions with room codes, a synchronised timer and a live leaderboard.
- Results and analytics: overview, quiz-wise and session-wise views, most-missed questions, per-student answer review and CSV export.
- AI practice quiz from missed questions (opens the generator prefilled; nothing is generated until the teacher confirms).
- Notifications, account settings and a visible AI quota.

**Student**
- Join classrooms and live quizzes by code.
- Timed self-paced assessment with automatic evaluation.
- Results history, score bands, topic strengths, badges and shareable results.
- Live quizzes from joined classrooms are shown on the dashboard.

**Accounts**
- Email sign-up and sign-in with Teacher and Student roles.
- Password reset with an emailed one-time code.

## Tech stack

| Layer | Technology |
| --- | --- |
| App | React Native, Expo, Expo Router, TypeScript |
| Auth | Supabase Auth |
| Database | Supabase PostgreSQL with Row Level Security |
| Realtime | Supabase Realtime (private Broadcast channels) |
| Server logic | Supabase Edge Functions (Deno), SQL functions |
| AI | Google Gemini API, called only from the Edge Function |

## Project structure

```
src/
  app/            Expo Router routes: (auth), (teacher), (app) = student, live/
  features/       Screens grouped by area: teacher/, student/, quiz/, dashboard/
  components/     Reusable UI: quiz/, analytics/, classroom/, student/, teacher/, live/
  services/       Supabase data access (auth, quiz, session, analytics, AI)
  hooks/          Shared hooks, including use-live-session (realtime)
  lib/            Helpers: supabase client, realtime, CSV, stats, sharing
  types/          Shared TypeScript types
supabase/
  migrations/     Database schema, RLS policies and SQL functions (apply in order)
  functions/      generate-quiz Edge Function (Gemini)
  sql/            Manual verification queries
```

## Getting started

### Prerequisites
- Node.js 20 or newer
- A Supabase project
- A Google Gemini API key (the free tier is enough)

### 1. Install

```bash
npm install
```

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in the values from **Supabase → Project Settings → API**:

```
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

These two values are public and are bundled into the app. Never put the Gemini key or the Supabase service-role key in the app or in `.env.local`.

### 3. Database

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

This applies everything in `supabase/migrations/` in order: tables, RLS policies, live session functions, realtime broadcast and the AI quota.

### 4. Edge Function and Gemini secret

```bash
npx supabase secrets set GEMINI_API_KEY=<your-key> GEMINI_MODEL=gemini-3.5-flash-lite
npx supabase functions deploy generate-quiz
```

### 5. Password reset email

In **Supabase → Authentication → Email Templates → Reset Password**, make the email show the code with `{{ .Token }}`. The app asks for this code; it does not use a link.

### 6. Run

```bash
npm run start     # Expo dev server (scan the QR code with Expo Go)
npm run android
npm run web
npm run lint
npm test          # unit tests (Node built-in runner, no extra packages)
```

The unit tests in `tests/` cover quiz validation, live leaderboard ranking, teacher analytics, student stats and CSV export.

## AI usage limits

Gemini is used on its free tier, so the server protects the shared quota:

- 400 generations per day in total, with 150 reserved for teachers.
- 5 per teacher and 2 per student each day, with a 30-second cooldown between requests.
- At most 10 questions per generation.
- Identical requests are served from a cache instead of calling Gemini again.
- If Google returns an error (5xx, timeout), the user's allowance is refunded and generation pauses globally for 30 seconds.

The limits live in the `ai_quota_config` table and can be changed there.

## Building an Android APK

The project uses EAS Build (`eas.json`). The `preview` profile builds an installable APK; `production` builds an app bundle for the Play Store.

```bash
npx eas-cli login
npx eas-cli init                       # first time only: links the project to your Expo account

# .env.local is not uploaded, so give the build its public variables
npx eas-cli env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value <url> --visibility plaintext
npx eas-cli env:create --environment preview --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <key> --visibility plaintext

npx eas-cli build --platform android --profile preview
```

When the build finishes, EAS gives you a link to download the APK.

## Hosting the web version

The web app is a single-page app (`app.json` → `web.output: "single"`), so any static host works:

```bash
npx expo export -p web   # builds into dist/
```

- **Netlify** or **Vercel**: import the GitHub repository. `netlify.toml` and `vercel.json` already set the build command, the `dist` folder and the rewrite that sends every route to `index.html`.
- Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as environment variables in the host's settings.
- Add the site URL to **Supabase → Authentication → URL Configuration**.

## Security

- Every table uses Row Level Security, and roles are checked on the server.
- Scoring, ranking and quota checks run in SQL functions, not on the client.
- The Gemini API key exists only as an Edge Function secret.
- Live updates use private realtime channels that only session members can join.
