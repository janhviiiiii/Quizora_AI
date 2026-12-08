# 🧠 Quizora AI

### AI-Powered Live Quiz Platform

**Create • Host • Learn!**

![Expo](https://img.shields.io/badge/Expo-SDK%2058-6841B5?style=for-the-badge)
![React Native](https://img.shields.io/badge/React%20Native-TypeScript-9670DD?style=for-the-badge)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Realtime-A585E8?style=for-the-badge)
![Gemini](https://img.shields.io/badge/AI-Google%20Gemini-6841B5?style=for-the-badge)
![Platforms](https://img.shields.io/badge/Platforms-Android%20%7C%20Web%20%7C%20iOS-9670DD?style=for-the-badge)

A real-time quiz and assessment platform for classrooms, built with React Native, Expo, Supabase and Google Gemini.

**🌐 Live web app:** [quizoraai-app.vercel.app](https://quizoraai-app.vercel.app)

---

## Overview

Quizora AI lets teachers write quizzes by hand or generate them with Google Gemini, then host them as live sessions. Students join with a room code. Answers are graded automatically, the leaderboard updates live, and both roles get results and analytics.

It was built as an MCA capstone project. One Expo codebase runs on **Android**, **web** and **iOS**, and the web version can be installed as an app (PWA).

## Features

### 👩‍🏫 Teacher

- Create, edit and manage multiple-choice quizzes
- Generate quizzes with Gemini by topic, difficulty, subtopics and extra instructions
- AI answers are cross-checked, and doubtful questions are flagged for review before saving
- Classrooms with join codes and a student roster
- Live sessions with room codes, a synchronised timer and a live leaderboard
- Results and analytics: overview, quiz-wise and session-wise views, most-missed questions, per-student answer review and CSV export
- AI practice quiz from missed questions (opens the generator prefilled; nothing is generated until the teacher confirms)
- Notifications, account settings and a visible AI quota

### 🎓 Student

- Join classrooms and live quizzes by code
- Timed self-paced assessments with automatic evaluation
- Results history, score bands, topic strengths, badges and shareable results
- Live quizzes from joined classrooms are shown on the dashboard

### 🔐 Accounts

- Email sign-up and sign-in with Teacher and Student roles
- Password reset with an emailed link that opens a reset page in the browser

## User Roles

| Role | Navigation | Main actions |
| :--- | :--- | :--- |
| 👩‍🏫 Teacher | Side menu | Create and generate quizzes, manage classrooms, host live sessions, view analytics |
| 🎓 Student | Bottom bar on phones, top bar on wide screens | Join classrooms and live quizzes, attempt assessments, track results |

## How a Live Quiz Works

1. The teacher picks a quiz and starts a live session, which creates a room code.
2. Students enter the room code to join the session.
3. The teacher starts the quiz, and every device follows the same synchronised timer.
4. Answers are scored on the server.
5. The leaderboard updates live, and results are saved for both roles.

## AI Quiz Generation

Gemini is called only from a Supabase Edge Function, so the API key never reaches the app. The free tier is shared, so the server protects the quota:

| Limit | Value |
| --- | ---: |
| Generations per day (total) | 400 |
| Reserved for teachers | 150 |
| Per teacher per day | 5 |
| Per student per day | 2 |
| Cooldown between requests | 30 seconds |
| Questions per generation | 10 max |

- Identical requests are served from a cache instead of calling Gemini again.
- If Gemini is overloaded, rate-limited or times out, the request is retried on backup models (up to 3 attempts).
- If every attempt fails, the user's allowance is refunded. Generation pauses for everyone only when every model is rate-limited.

The limits live in the `ai_quota_config` table and can be changed there.

## Technology Stack

| Component | Technology |
| --- | --- |
| App | React Native, Expo, Expo Router, TypeScript |
| Authentication | Supabase Auth |
| Database | Supabase PostgreSQL with Row Level Security |
| Realtime | Supabase Realtime (private Broadcast channels) |
| Server logic | Supabase Edge Functions (Deno) and SQL functions |
| AI | Google Gemini API |
| Web hosting | Vercel (static single-page app) |
| Android builds | EAS Build |
| Version control | Git and GitHub |

## Project Architecture

```text
src/
├── app/            # Expo Router routes: (auth), (teacher), (app) = student, live/
├── features/       # Screens grouped by area: teacher/, student/, quiz/, dashboard/
├── components/     # Reusable UI: quiz/, analytics/, classroom/, student/, teacher/, live/
├── services/       # Supabase data access (auth, quiz, session, analytics, AI)
├── hooks/          # Shared hooks, including use-live-session (realtime)
├── lib/            # Helpers: Supabase client, realtime, CSV, stats, sharing
└── types/          # Shared TypeScript types

supabase/
├── migrations/     # Schema, RLS policies and SQL functions (applied in order)
├── functions/      # generate-quiz Edge Function (Gemini)
└── sql/            # Manual verification queries

tests/              # Unit tests (Node built-in test runner)
```

## Security

- Every table uses Row Level Security, and roles are checked on the server.
- Scoring, ranking and quota checks run in SQL functions, not on the client.
- The Gemini API key exists only as an Edge Function secret.
- Live updates use private realtime channels that only session members can join.

## Getting Started

### Prerequisites

- Node.js 20 or newer
- A Supabase project
- A Google Gemini API key (the free tier is enough)

### 1. Install

```bash
git clone https://github.com/janhviiiiii/Quizora_AI.git
cd Quizora_AI
npm install
```

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in the values from **Supabase → Project Settings → API**:

```env
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

These two values are public and are bundled into the app.

> ⚠️ Never put the Gemini key or the Supabase service-role key in the app or in `.env.local`.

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

To choose the backup models yourself, set the optional `GEMINI_FALLBACK_MODELS` secret, for example `gemini-flash-latest,gemini-2.5-flash-lite`.

### 5. Password reset link

The reset email links to the web app's `/reset-password` page. In **Supabase → Authentication → URL Configuration**, add these to **Redirect URLs**:

- `https://<your-site>/reset-password`
- `http://localhost:8081/reset-password` (local testing)

The Android and iOS apps send the link to the hosted web app. Set `EXPO_PUBLIC_WEB_URL` if your site is not `https://quizoraai-app.vercel.app`.

### 6. Run

```bash
npm run start     # Expo dev server (scan the QR code with Expo Go)
npm run android
npm run web
npm run lint
npm test          # unit tests
```

The unit tests in `tests/` cover quiz validation, live leaderboard ranking, teacher analytics, student stats and CSV export.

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

## Hosting the Web Version

The web app is a single-page app (`app.json` → `web.output: "single"`), so any static host works:

```bash
npx expo export -p web   # builds into dist/
```

- **Vercel** or **Netlify**: import the GitHub repository. `vercel.json` and `netlify.toml` already set the build command, the `dist` folder and the rewrite that sends every route to `index.html`.
- Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as environment variables in the host's settings.
- Add the site URL to **Supabase → Authentication → URL Configuration**, along with `<site URL>/reset-password` under **Redirect URLs**.

---

**🧠 Quizora AI — Create • Host • Learn!**
