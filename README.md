# Same-Same

A mobile word game with ASL input. Sit. Stay. Sign. Roll a letter, get 12 categories, and answer each one before the timer runs out. Type your answers or sign them to the camera. Marley, a fawn Akita, is the mascot.

## Credits

- Created by Jesse Ragsdale, with Jena White and Rachel Schulbaum
- Built by GENEVIEVE Technology
- Made for the Sign-Speak Hackathon

Marley is Jesse's fawn Akita.

## Contents

| To do this | Read |
| - | - |
| Run the app on your machine | [Setup](#setup), [Environment](#environment) |
| Understand or deploy the Sign-Speak proxy | [Why there is a proxy](#why-there-is-a-proxy), [The proxy](#the-proxy), [Deploying the proxy](#deploying-the-proxy-eas-hosting) |
| Learn how a feature works and how to set it up | [Learn to play](#learn-to-play-first-run-onboarding), [Accounts](#accounts-supabase), [Daily Letter](#daily-letter), [Hints](#hints), [Buying hints](#buying-hints), [Real words](#real-words), [Multiplayer](#multiplayer), [Tablets](#tablets) |
| Find your way around the code | [Architecture](#architecture) |
| See what is left to do | [Next steps](#next-steps) |

## Setup

Requires Node 22.13 or later. On Node 20 the dev server crashes on start (`Promise.withResolvers is not a function`). With nvm, run `nvm use` in the project folder; `.nvmrc` selects Node 22.

```bash
npm install
cp .env.example .env    # optional: connect Sign-Speak (see below)
npx expo start
```

Then open the app in a development build, an iOS simulator or an Android emulator. With nothing set in `.env`, the app runs on the mock Sign-Speak service, so a whole round is playable out of the box.

**Realtime signing does not work in Expo Go.** It uses `react-native-webrtc`, which is native code that Expo Go does not include. In Expo Go the app is written to fall back to clip upload, but that has not been tested. Use a development build instead:

```bash
npx expo run:ios        # or: npx expo run:android   (builds locally; needs Xcode or Android Studio)
```

A cloud build (`npx eas-cli@latest build --profile development`) also works; `eas.json` and `expo-dev-client` are already set up.

The web version needs no build: `npx expo start --web`.

| Command | What it does |
| - | - |
| `npx expo start` | Start the dev server |
| `npm test` | Run the Jest unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint (Expo config) |

Notes for testing ASL input:

- Simulators have no usable camera. With the mock service active, the capture screen shows a **Skip camera (mock result)** button so the recognize-and-submit flow can be tested anywhere.
- The web build cannot record video (an `expo-camera` limit), so signing falls back to typing there.
- The mock returns a word that starts with the round letter. Every fourth result is low-confidence, to exercise that path.

## Environment

| Variable | Where it lives | Purpose |
| - | - | - |
| `EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL` | App | Address of the deployed proxy, ending in `/api/signspeak`. The production path. |
| `EXPO_PUBLIC_SIGN_SPEAK_API_KEY` | App, **development only** | Direct Sign-Speak key, used when no proxy URL is set. Ignored by production builds. |
| `EXPO_PUBLIC_SIGN_SPEAK_APP_TOKEN` | App | Shared app token sent to the proxy. Must match `SIGN_SPEAK_APP_TOKEN`. |
| `SIGN_SPEAK_API_KEY` | Server only | The key the proxy uses. Never bundled into the app. |
| `SIGN_SPEAK_APP_TOKEN` | Server only | The app token the proxy requires. |
| `EXPO_PUBLIC_SIGN_SPEAK_MODEL` | App | Optional. Model for clip upload only. Default `iris.5.glance`. |
| `EXPO_PUBLIC_SIGN_SPEAK_CLIP_UPLOAD` | App | Optional. Set to `1` to use clip upload instead of realtime sessions (the fallback). |
| `SIGN_SPEAK_ALLOWED_ORIGINS` | Server only | Optional. Comma-separated web origins, other than the proxy's own, that may call the proxy from a browser. `localhost` is always allowed. `*` stands for the start of a host name (`https://*.on.expo.app` allows Expo tunnel addresses); use a wildcard on a development deployment only. On EAS Hosting, setting it at all opens the proxy to every web origin (see below), so leave it unset in production. |
| `EXPO_PUBLIC_SUPABASE_URL` | App | Optional. Supabase project address. With it or the key unset, the game runs signed out. |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | App | Optional. Supabase publishable key (public). `EXPO_PUBLIC_SUPABASE_ANON_KEY` is read as a fallback. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Supabase service role / secret key, used by every API route that reads or writes the database (account deletion, Daily Letter, hints, purchases, matches). Never bundled into the app. |
| `SUPABASE_URL` | Server only | Optional. Supabase project address for the API routes. `EXPO_PUBLIC_SUPABASE_URL` is used when it is unset. |
| `DAILY_CRON_SECRET` | Server only | Lets the day-end job call `/api/daily/finalize` (see Daily Letter). |
| `EXPO_PUBLIC_API_BASE_URL` | App | Optional. Server that hosts the API routes, when it is not the Sign-Speak proxy's. |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | App | Optional. RevenueCat public iOS key (`appl_...`). Without it, the Hints screen shows no packs to buy on iOS. |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | App | Optional. RevenueCat public Android key (`goog_...`). Without it, the Hints screen shows no packs to buy on Android. |
| `REVENUECAT_WEBHOOK_AUTH` | Server only | The exact `Authorization` header value RevenueCat sends to `/api/purchases/webhook`. Without it the webhook answers 500 and no bought hints are credited. |
| `REVENUECAT_ALLOW_TEST_STORE` | Server only | Optional. `1` also credits RevenueCat Test Store purchases, which are simulated and free. Development deployments only. |
| `EXPO_PUSH_ACCESS_TOKEN` | Server only | Optional. An Expo access token for sending match notifications. Needed only when enhanced push security is on for the Expo project. |
| `SIGN_SPEAK_REALTIME_MODEL` | Server only | Optional. Final model for realtime sessions. Default `iris.5.glance`. |
| `SIGN_SPEAK_REALTIME_INTERIM_MODEL` | Server only | Optional. Model for the live interim text. Default `iris.5.glimpse`. |

`.env` is in `.gitignore`. Do not commit it.

### Why there is a proxy

Sign-Speak issues **secret keys only**, and a secret key must not ship inside an app. Every `EXPO_PUBLIC_` variable is bundled into the client app, where anyone who has the app can read it. So the app reaches Sign-Speak in one of these ways:

| Build | Configuration | What happens |
| - | - | - |
| Any | `EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL` set | The app asks the proxy for a short-lived client secret and connects to Sign-Speak with it. No key is in the app. |
| Development | No proxy URL, `EXPO_PUBLIC_SIGN_SPEAK_API_KEY` set | The app mints client secrets (and uploads clips) with the key itself and logs a warning. |
| Development | Neither set | The mock service is used. |
| Production | No proxy URL | Signing is refused with a configuration error; players can still type. The direct key is not read, and the bundler leaves it out of the build. |

To use the mock service on purpose, run a development build with neither variable set.

### The proxy

`app/api/signspeak/[...path]+api.ts` is an Expo Router API route. Its logic is in `src/server/signSpeakProxy.ts`.

- **Key:** it reads `SIGN_SPEAK_API_KEY` from the server environment, adds it as the `Authorization` header, and never returns it.
- **App token:** every request must carry an `X-App-Token` header equal to `SIGN_SPEAK_APP_TOKEN`, or it gets a 401. The token is not passed on to Sign-Speak. If the server has no token configured, the proxy answers 500 instead of running open.
- **Allowlist:** it forwards only the three recognition calls the app makes, and answers 404 for anything else:
  - `POST /sign/translations`
  - `GET /sign/translations/{id}`
  - `POST /sign/translations/{id}/cancel`
- **Body size:** 25 MB at most. A clip is up to 8 seconds of 480p video with no audio, sent as base64.
- **Rate limit, per IP address per minute:** 10 new recognitions and 300 requests in total (one recognition polls about once a second).
- **Timeout:** 30 seconds waiting for Sign-Speak, then a 504.

The rate limit is held in memory, so each server instance counts separately. It is a brake on abuse, not an exact quota.

**The app token is not real security.** The app sends `EXPO_PUBLIC_SIGN_SPEAK_APP_TOKEN`, which is bundled into the app like every `EXPO_PUBLIC_` value, so anyone who takes the app apart can read it. It stops drive-by use of the proxy URL and nothing more. The proper fix is per-user sign-in, or device attestation (App Attest on iOS, Play Integrity on Android).

- **Other web origins (CORS):** a browser page on a different origin from the proxy (the web app on `localhost` calling a deployed proxy, or a web app hosted elsewhere) needs the proxy's permission. `localhost` on any port is always allowed; add others with `SIGN_SPEAK_ALLOWED_ORIGINS`. To use the web app through the Expo tunnel, set `SIGN_SPEAK_ALLOWED_ORIGINS=https://*.on.expo.app` on a development deployment of the proxy and leave it unset in production. A bare `*` is ignored, so the variable cannot open the proxy to every origin. The same origin and the native apps do not need this. It is not access control: the app token is.

  **On EAS Hosting the list works as a switch.** EAS replaces the `Origin` header with the proxy's own address before the route sees it, so the proxy cannot tell which site is calling. A deployment with `SIGN_SPEAK_ALLOWED_ORIGINS` set therefore answers every other origin (`Access-Control-Allow-Origin: *`), and one without it refuses them all, `localhost` included. Entry-by-entry checking and the always-allowed `localhost` apply only where the caller's origin reaches the route.

`web.output` is set to `"server"` in `app.json`, which API routes require. Pages are rendered on the server first, where the device's colour scheme is unknown, so `useTheme` renders the light theme until the page has hydrated in the browser and then switches. A device in dark mode shows light for one frame on a full page load.

**Each variable once in `.env`.** If a variable appears twice, the last line wins, even when it is empty. An empty `EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL=` further down the file silently switches a development build to the mock service. In a development build the console says which path signing uses and why, on a line starting `[sign-speak] capture path:`.

#### Realtime client secrets

`app/api/signspeak/realtime/client_secrets+api.ts` (logic in `src/server/signSpeakRealtimeMint.ts`) answers `POST /api/signspeak/realtime/client_secrets`. The app calls it once per signed answer, then connects to Sign-Speak directly over WebRTC with the client secret it gets back.

- **App token:** required, as above.
- **Fixed session:** the server builds the session config and never reads the request body. A caller cannot choose a model, add a modality or ask for a longer-lived secret. The config is `modalities: ["slr"]`, `slr.model` `iris.5.glance`, `slr.interim` `{ model: iris.5.glimpse, rate_hz: 3 }`, `fps: 30`, and a secret that must be used within 60 seconds. Sign-Speak locks this into the secret; the session cannot be changed afterwards. The two models can be changed with `SIGN_SPEAK_REALTIME_MODEL` and `SIGN_SPEAK_REALTIME_INTERIM_MODEL` on the server.
- **Response:** only `client_secret` (`value`, `expires_at`) and `ice_servers` (the relay servers WebRTC needs to connect). The secret key is never returned.
- **Rate limit:** 10 secrets per IP address per minute, held in memory like the limit above.
- **What a client secret can do:** start one session with that config, billed to the server's key. It cannot call any other Sign-Speak endpoint.

Billing, from Sign-Speak's docs: recognition is charged in seconds of video per recognized utterance, at the rate of the more expensive of the two models. An account runs 2 realtime sessions at once by default; further sessions wait in line. Ask Sign-Speak to raise this before many people play at the same time.

The three clip-upload routes above stay until realtime has been proven on devices. Then they can be removed.

### Deploying the proxy (EAS Hosting)

1. Install the CLI and sign in:

   ```bash
   npm install --global eas-cli
   eas login
   ```

2. Store the key on Expo's servers. Use **`sensitive`** visibility: Expo's docs state that EAS Hosting can deploy only plain text and sensitive variables, and that secret-visibility variables cannot be deployed with it.

   ```bash
   eas env:create --name SIGN_SPEAK_API_KEY --value <your key> --environment production --visibility sensitive
   ```

   Then make up an app token and store it the same way:

   ```bash
   openssl rand -hex 32    # prints a random token; use it below and in step 4
   eas env:create --name SIGN_SPEAK_APP_TOKEN --value <the token> --environment production --visibility sensitive
   ```

3. Build the server bundle and deploy it. The first deploy asks you to pick a preview subdomain.

   ```bash
   npx expo export --platform web
   eas deploy --environment production          # a preview deployment, with its own URL
   eas deploy --environment production --prod   # promote to the production URL
   ```

4. Point the app at it. Use the production URL that `eas deploy` prints, with `/api/signspeak` on the end:

   ```bash
   # .env, and the same variable in the EAS environment used for app builds
   EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL=https://<your-subdomain>.expo.app/api/signspeak
   EXPO_PUBLIC_SIGN_SPEAK_APP_TOKEN=<the token>
   ```

   Restart the dev server (`npx expo start --clear`) or rebuild the app so the new value is picked up.

5. Check it. The first call should answer 404 (the route is live and the allowlist works). The second should answer 401 (the app token is required):

   ```bash
   curl -i https://<your-subdomain>.expo.app/api/signspeak/usage
   curl -i https://<your-subdomain>.expo.app/api/signspeak/sign/translations/test
   ```

To run the proxy locally instead, put `SIGN_SPEAK_API_KEY`, `SIGN_SPEAK_APP_TOKEN` and the matching `EXPO_PUBLIC_SIGN_SPEAK_APP_TOKEN` in `.env`, run `npx expo start`, and set `EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL` to the dev server's address plus `/api/signspeak`.

## How to play (first-run onboarding)

A guided walkthrough over a demo of the real play screen (letter B, three categories, the clock stopped). The screen is `app/learn.tsx`, the captions are in `src/learn/content.ts` and the step rules are in `src/learn/walkthrough.ts`.

1. **Coach marks:** each part of the play screen is lit in turn with a short caption: the letter, the categories, the timer, Marley moving to the bone (a whole round goes by in a few seconds, and she eats it), the Sign button, the camera view connecting (red border and "Live"), the words Sign-Speak reads (both drawn by `src/learn/DemoCamera.tsx`, with no camera or connection), the Type switch, and Finish round.
2. **One signed word:** the player taps Sign answer on the first category and signs one word. This uses the real recognition path, so it spends Sign-Speak seconds like any answer.
3. **Auto-submit:** the answer lands in the category, accepted or rejected by the same rules as a real round (confidence floor, round letter). A rejected read can be retried, up to three attempts in all (`MAX_SIGN_ATTEMPTS`). The player can also continue without signing.
4. **The rest of a round:** "repeat, then Finish round", while the demo timer runs to 0:00 to show the round ending by itself. With reduce motion on, the timer jumps to 0:00.
5. **Finish:** back to the home screen.

Skip is on every step. The one picture is in `assets/learn/` (a placeholder; see `assets/learn/README.md`).

When it shows (`src/learn/gating.ts`):

- **New account:** shown while `profiles.onboarding_completed_at` is null.
- **Returning player on a new install:** not shown. The mark is on the profile, and it is copied to the device after sign-in.
- **Signed out:** offered once on first launch. That is remembered on the device, and copied to the profile on the next sign-in, so making an account later does not show it again.
- **Finish or Skip** both mark it done. It can be opened again at any time from the main menu; a replay changes nothing.

## Accounts (Supabase)

Signing in is optional. The game plays the same signed out. An account is for the leaderboard, hints and saved progress, and screens for those show a sign-in prompt (`SignInPrompt`) when nobody is signed in.

### How it works

- **Providers:** Sign in with Apple and Google, through Supabase Auth.
  - **Apple on iOS:** the system sheet (`expo-apple-authentication`), then `signInWithIdToken`. No browser.
  - **Google everywhere, Apple on Android and web:** OAuth in a browser. Phones use an in-app browser session that returns to `same-same://auth/callback`. Web uses a full-page redirect that returns to `/account`.
- **Session:** kept in the keychain / keystore on phones (`expo-secure-store`, split into parts because some iOS releases refuse values over about 2048 bytes) and in `localStorage` on web.
- **Profile:** `public.profiles`, one row per user: `id` (the auth user id), `display_name`, `created_at`, `onboarding_completed_at`, `hint_balance`. A database trigger creates the row when the user is created.
- **Row level security:** a user can read their own row and change `display_name` and `onboarding_completed_at` on it. `hint_balance` has no client UPDATE right; only the server (service role) changes it (see Hints). Clients cannot insert or delete rows.
- **Account deletion:** `POST /api/account/delete` (an Expo API route). The app sends its session token, Supabase Auth says whose it is, and that user is deleted with the service role key. Apple requires in-app deletion for apps that create accounts.

Code: `src/auth/` (provider, sign-in flows, storage), `src/services/supabase.ts` (client), `app/account.tsx` (screen), `src/server/accountDelete.ts` (deletion), `supabase/migrations/` (SQL).

### Setup

1. **Apply the migrations.** With the Supabase CLI:

   ```bash
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

   This applies every file in `supabase/migrations/`, in order, that the database does not have yet. Accounts need the first one, `20261223000100_profiles.sql`; the later sections name theirs.

2. **Set the app variables** in `.env` (and in the EAS environments used for builds):

   ```bash
   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key from Project Settings, API Keys>
   ```

   Both are public by design.

3. **Set the server key** in each EAS environment the API routes are deployed from. It is a secret: never put it in `.env` files you share, and never give it an `EXPO_PUBLIC_` name.

   ```bash
   npx eas-cli env:set --name SUPABASE_SERVICE_ROLE_KEY --environment production --environment development --visibility sensitive
   ```

   Then export and redeploy, because variables are captured at deploy time.

4. **Redirect URLs.** In Supabase, Authentication, URL Configuration, add:

   - `same-same://auth/callback` (phones)
   - `https://<your-subdomain>.expo.app/account` (hosted web)
   - `http://localhost:8081/account` (web development)

   Set the Site URL to the hosted web address.

5. **Apple.**
   - In the Apple Developer portal, turn on the Sign in with Apple capability for the app ID (`com.t3hg33k.same-same`). `app.json` already sets `ios.usesAppleSignIn`.
   - In Supabase, Authentication, Providers, Apple: enable it and add the bundle ID `com.t3hg33k.same-same` to Client IDs. That is all the iOS app needs.
   - For Apple on Android and web (the browser flow): create a Services ID and a sign-in key in the Apple Developer portal, add `https://<project-ref>.supabase.co/auth/v1/callback` as its return URL, and enter the Services ID (listed first in Client IDs) and the generated secret in the Apple provider. Apple's secret expires every six months.

6. **Google.**
   - In Google Cloud, create an OAuth client of type Web application with the authorised redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
   - In Supabase, Authentication, Providers, Google: enable it and enter that client's ID and secret.

7. **Rebuild the development builds.** `expo-secure-store`, `expo-apple-authentication`, `expo-web-browser` and `expo-crypto` are native code, and Sign in with Apple is an entitlement, so builds made before this change cannot sign in.

## Daily Letter

One letter and one set of 12 categories a day, the same for every player, with 3:00 on the clock. The day is the UTC day. Anyone can play; a signed-in player's first play of the day is scored and goes on the leaderboard. Later plays, and plays without an account, are unscored.

### Scoring

- An answer counts if it starts with the day's letter and is made of real words (the same rules as a normal round; see Answer rules and Real words).
- **Rarity:** an answer is worth `max(1, round(3 × (1 − share)))` points, where `share` is the fraction of the day's players who gave the same answer for that category. Answers are compared without case, accents, punctuation or a leading "a / an / the".
- **Sign streak:** answers signed and accepted on the first try build a streak: ×1.5 from the 3rd in a row, ×2 from the 5th. Answers count in the order they were given. A typed answer, a hint, a rejected read, pressing Redo after something was recognized, or signing a category a second time ends the streak. The play screen shows the streak from 2 in a row.
- **Provisional, then final:** the score shown after a round is provisional, because rarity depends on who else plays. When the day ends, every score is worked out again against everyone who played, and `final_score` and `rank` are stored. Equal scores share a rank (1, 1, 3).

### Nothing is scored on the phone

The app sends only the date and the answers (`POST /api/daily/submit`). The server works out the day's letter and categories itself from the date, checks the answers, scores them against the other players' stored answers, and writes the row with the service role key. Clients have no write access to `daily_scores` (row level security: read your own rows only). One row per player per day is enforced by a unique constraint, so a second submit is refused with `already_played`.

| Route | Who | What |
| --- | --- | --- |
| `POST /api/daily/submit` | signed-in player | Stores the answers, returns the provisional score, rank and per-answer points. |
| `GET /api/daily/leaderboard?day=today\|yesterday` | signed-in player | Top 50 and the caller's own rank. Today is provisional; yesterday is final. |
| `POST /api/daily/finalize` | day-end job (`x-cron-secret`) | Recomputes a finished day and stores final scores and ranks. Safe to repeat. |

A day takes entries until 00:10 UTC the next day, so a round started just before midnight still counts. If the day-end job has not run, the first request for yesterday's leaderboard finalizes it.

Code: `src/game/{daily,dailyScoring,rarity,streak,answerLog}.ts` (rules, shared by app and server), `src/server/daily*.ts` (routes), `app/daily.tsx`, `app/leaderboard.tsx`, `app/results.tsx`, `supabase/functions/finalize-daily/` (day-end job).

The day's round is dealt from `src/data` on both sides, so **the app and the server must ship the same category bank**. Redeploy the server whenever the bank changes, or players on a new app build will have answers dropped for categories the server does not know.

### Setup

1. **Apply the migration** (`supabase/migrations/20261223000200_daily_scores.sql`):

   ```bash
   npx supabase db push
   ```

2. **Make a secret for the day-end job** and store it on the server. It never goes in the app.

   ```bash
   openssl rand -hex 32
   npx eas-cli env:set --name DAILY_CRON_SECRET --environment production --environment development --visibility sensitive
   ```

   `SUPABASE_SERVICE_ROLE_KEY` must also be set there (see Accounts). Then export and redeploy.

3. **Deploy the day-end function** and give it the server address and the same secret:

   ```bash
   npx supabase functions deploy finalize-daily
   npx supabase secrets set APP_API_URL=https://<your-subdomain>.expo.app DAILY_CRON_SECRET=<the same value>
   ```

4. **Schedule it** for 00:15 UTC, after the entry window closes. In the Supabase dashboard: Integrations, Cron, create a job with the schedule `15 0 * * *` that calls the Edge Function `finalize-daily` with POST. To finalize an earlier day by hand, call the function with the body `{ "date": "YYYY-MM-DD" }`.

### Known limits

- **A real word is not always a right answer.** Made-up words are refused (see Real words), but "Banana" is still accepted for "Animals", and because nobody else gives it, it earns the top rarity score. Nothing checks that an answer fits its category.
- **The clock is not enforced by the server.** A modified app could take longer than 3:00, and `method` / `firstTry` and the order of the answers are reported by the app, so a modified app could claim a sign streak it did not earn.
- Today's board is recomputed from every entry on each request. That is fine for hundreds of players a day; beyond that it needs caching.

## Hints

A signed-in player can spend a hint to have an example answer filled in for a category. The Hint button is on every category that has no valid answer yet, and is enabled only while the player has a hint to spend.

- **Where:** classic rounds, and Daily Letter plays that are not scored. Never in a scored Daily Letter round, so hints cannot buy leaderboard points.
- **Balance:** `profiles.hint_balance`. Every account starts with 3, and each scored Daily Letter play earns 1 (earning stops at 99). More can be bought (see Buying hints).
- **Cost:** one hint per answer. A hinted answer scores like any other in a classic round, is marked "hint" on the results screen, and ends a sign streak.
- **Answers:** a pre-written list, `src/data/hintAnswers.json`: one example answer per category and letter, or `null` where there is no well-known one. When the list has none, the player is told and nothing is spent. `src/data/__tests__/hintAnswers.test.ts` checks the list against the category bank. **Add answers there whenever a category is added.**

### Nothing is spent on the phone

| Route | Who | What |
| --- | --- | --- |
| `POST /api/hints/spend` | signed-in player | Body `{ categoryId, letter, used }`. Takes one hint and returns `{ answer, balance }`. |

The server looks the answer up, then takes the hint with one SQL statement (`spend_hint`) that only succeeds when the balance is above zero. The app has no write access to `hint_balance`. The answer list is imported by the API route only, so it is not inside the app.

To keep hints out of scored play, the server refuses a hint for the letter and a category of an open Daily Letter day until the player has an entry for that day (`daily_in_play`). The play screen also hides the Hint button in a scored round.

Code: `src/game/hints.ts`, `src/server/{hints,hintStore,hintRoutes}.ts`, `src/services/hints.ts`, `app/api/hints/spend+api.ts`, `supabase/migrations/20261226000100_hints.sql`.

### Setup

Apply the migration (`npx supabase db push`), then export and redeploy the server. The migration gives every existing account the 3 starter hints.

## Buying hints

Hint packs are consumable in-app purchases, sold through the App Store on iOS and Google Play on Android with RevenueCat (`react-native-purchases`). Both stores use the same product ids. Web shows no packs.

| Product id | RevenueCat package | Hints |
| --- | --- | --- |
| `com.t3hg33k.samesame.hints4` | `hints4` | 4 |
| `com.t3hg33k.samesame.hints12` | `hints12` | 12 |
| `com.t3hg33k.samesame.hints30` | `hints30` | 30 |

The product ids and what each is worth are in `src/game/hintPacks.ts`. Prices are never in the code: the Hints screen (`app/hints.tsx`, opened from Account) shows the price the store returns for the player's country.

### The app never adds hints

1. RevenueCat is started when the app starts, and its customer follows the account: `logIn(account id)` on sign-in, `logOut()` on sign-out. The Hints screen lists the packages of the `default` offering, and a purchase is made as that customer. Apple or Google takes the payment.
2. RevenueCat checks the purchase with the store and posts a `NON_RENEWING_PURCHASE` event to `POST /api/purchases/webhook`.
3. The server checks the `Authorization` header against `REVENUECAT_WEBHOOK_AUTH`, looks up what the product is worth, and calls `credit_hint_purchase`, which records the store transaction in `hint_purchases` and adds the hints in one database transaction.
4. The Hints screen reads the balance every 2 seconds, for up to 30 seconds, until it goes up.

- **Once only:** `hint_purchases` has one row per store transaction, so an event that arrives twice adds nothing the second time. RevenueCat sends an event again (for about 80 minutes) when it does not get a 200.
- **Refunds:** a `CANCELLATION` event for a hint pack takes its hints back, once, and the balance stops at zero.
- **Stores:** App Store and Google Play purchases are credited. A transaction is known by its store and transaction id together.
- **Sandbox:** purchases from TestFlight and sandbox accounts are free and are credited like real ones. They are stored with `environment = 'SANDBOX'`.
- **Clients:** have no access to `hint_purchases` and cannot run the functions.

Code: `src/services/purchases.ts` (app), `src/server/{purchases,purchaseStore,purchaseRoutes}.ts`, `app/api/purchases/webhook+api.ts`, `supabase/migrations/20261226000200_hint_purchases.sql`.

`react-native-purchases` is held at version 11. Version 12 installs on iOS through Swift Package Manager only, and this app's other native libraries still use CocoaPods.

### Setup (iOS)

1. **App Store Connect.** The Paid Apps agreement must be active, with bank and tax details complete. Under the app, Monetization, In-App Purchases, create three **Consumable** products with the ids above, each with a price, a display name, a description and a review screenshot.
2. **RevenueCat.** Create a project and add an App Store app with the bundle id `com.t3hg33k.same-same`. Give it an In-App Purchase key from App Store Connect (Users and Access, Integrations, In-App Purchase). Import the three products and put them in the `default` offering as custom packages `hints4`, `hints12` and `hints30`. Do not attach them to an entitlement.
3. **App key.** Copy the public iOS key (`appl_...`) from Project Settings, API keys, and set it for builds:

   ```bash
   npx eas-cli env:create --name EXPO_PUBLIC_REVENUECAT_IOS_KEY --environment production --environment preview --environment development --visibility plaintext
   ```

4. **Webhook secret.** Make one and store it on the server:

   ```bash
   openssl rand -hex 32
   npx eas-cli env:create --name REVENUECAT_WEBHOOK_AUTH --environment production --environment development --visibility sensitive
   ```

   Enter the value as `Bearer <the secret>`, and use exactly the same text in the next step.
5. **Migration and server.** `npx supabase db push`, then export and redeploy the server.
6. **Webhook.** In RevenueCat, Integrations, Webhooks, add `https://<your-subdomain>.expo.app/api/purchases/webhook` with the authorization header value from step 4, for production and sandbox events. Send a test event: it should be answered 200.
7. **Refunds.** In App Store Connect, App Information, App Store Server Notifications, set the production and sandbox URLs RevenueCat shows for the app, so RevenueCat hears about refunds.
8. **Build.** The library is native code, so purchases need a new development or TestFlight build. Buying in TestFlight uses the sandbox and is free.

### Setup (Android)

The webhook, its secret and the migration are shared with iOS, so only the store side is new.

1. **Play Console.** Set up the payments profile. Upload a build that includes `react-native-purchases` to the internal testing track: Play does not let you create products before a build with the billing permission exists. Under Monetize, Products, In-app products, create three products with the ids above, set prices and activate them. Add test accounts under Settings, License testing.
2. **Service account.** In Google Cloud, enable the Google Play Android Developer API and create a service account with a JSON key. Invite its address in Play Console, Users and permissions, with access to financial data and to manage orders. Google can take up to 36 hours to accept the key.
3. **RevenueCat.** In the same project, add a Play Store app with the package `com.t3hg33k.samesame` and upload the JSON key. Import the three products as consumables and attach them to the existing `hints4`, `hints12` and `hints30` packages of the `default` offering.
4. **Refunds.** In the RevenueCat Play Store app settings, connect Google real-time developer notifications, so RevenueCat hears about refunds.
5. **App key.** Copy the public Android key (`goog_...`) and set it for builds:

   ```bash
   npx eas-cli env:create --name EXPO_PUBLIC_REVENUECAT_ANDROID_KEY --environment production --environment preview --environment development --visibility plaintext
   ```

6. **Build.** Make a new Android build and install it from the internal testing track with a license tester account. Purchases by license testers are free.

## Answer rules

These follow the Scattergories rulebook ([Hasbro, 2016](https://instructions.hasbro.com/api/download/C1941_en-us_scattergories-game.pdf)) and hold in every kind of round, on the phone and on the server:

- **The first word starts with the round's letter.** A leading "a", "an" or "the" does not count: "The Hobbit" is an H answer, not a T answer.
- **The same answer counts once in a round.** Given for a second category it scores 0, ends a sign streak and does not cancel another player's answer. The one that counts is the first in the category order, not the first one given, so that the app and the server agree. The row says "✗ Already used for 3. Foods".
- **"The same answer"** ignores case, accents, punctuation, extra spaces and a leading article. "Bear" and "bears", or "bear" and "polar bear", are different answers.
- **A hint is not spent on an answer the player already gave.** The app sends the round's other answers with the request (`used`).

Rules in the Hasbro book that the game does not have: double points for repeating the letter ("SpongeBob SquarePants"), challenging an answer and voting on it, and adding up two rounds.

Code: `src/game/sheet.ts` (`checkSheet`), `src/game/answers.ts`, `src/game/rarity.ts` (`answerKey`). **Redeploy the server together with a new app build**, or the two judge answers differently.

## Real words

An answer has to be made of real words. "Blorf" is refused for the letter B, in every kind of round: solo, Daily Letter, pass and play and matches.

- **What is known:** about 415,000 words. English words and names from SCOWL (sizes 10 to 80, names up to 95), city and country names from GeoNames, the words in `scripts/word-extras.txt` (brands and newer words), and every word of the hint answers. Words of two or three letters come only from the everyday lists, so that "Qx" is not taken for a word.
- **How an answer is read:** case, accents and apostrophes are ignored, and anything that is not a letter or a digit ends a word. Every word must be known. A single letter ("Vitamin C") and a number ("7 Up") are taken as they are.
- **Names and titles:** in Famous people, Movie titles, TV shows and Book titles any answer that starts with the letter is taken, because no list holds every name (`ANY_WORD_CATEGORY_IDS` in `src/game/words.ts`).
- **On the play screen:** the category row says "✗ Not a word we know". A signed answer is judged the same way as a typed one, on its row.
- **The words are stored as a Bloom filter** (`src/data/wordFilter.json`, about 700 KB) and not as a list, to keep the app small. A filter never refuses a word it holds, but it lets about 1 made-up word in 120 through.
- **The app and the server read the same file**, so they agree. After changing it, make a new app build and redeploy the server, or the two will judge answers differently.

When a real answer is refused, add the word to `scripts/word-extras.txt` and build the filter again. The word lists are downloaded, not kept in this repository; the script's first comment says where from.

```bash
node scripts/make-word-filter.mjs <folder with the downloaded lists>
```

City and country names are from [GeoNames](https://www.geonames.org), licensed CC BY 4.0. The English word lists are from [SCOWL](http://wordlist.aspell.net).

Code: `src/game/words.ts`, `src/game/answers.ts` (`checkAnswer`), `scripts/make-word-filter.mjs`, `src/game/__tests__/words.test.ts`.

## Multiplayer

Two ways to play against other people. Both use the same round as a solo game (one letter, 12 categories, 3:00) and the same scoring:

- an accepted answer nobody else gave for that category: **1 point**
- an accepted answer two or more players gave: **0 points** for each of them
- an answer the player already gave for an earlier category: 0 points
- a blank answer, one that does not start with the letter, or one that is not made of real words: 0 points

Answers are compared without case, accents, punctuation, extra spaces or a leading "a / an / the" ("Ice-cream" and "ice cream" are the same; "icecream" is not). Equal scores share a rank. No hints and no sign streak multiplier in multiplayer. The rules are in `src/game/multiplayer.ts`.

Multiplayer is opened from the home screen (`app/multiplayer.tsx`). Every multiplayer round is played on the normal Play screen, with hints switched off; when it ends, the app goes back to the game it belongs to instead of to Results. Both modes show their results with the same view (`src/components/MatchResults.tsx`): who won, every score, and every answer side by side.

### Pass and play

2 to 4 players on one phone, no account and no server. Each player plays the round in turn; between turns the phone is handed over and nobody's answers are shown until the last player has finished. The whole game is plain data and functions in `src/game/passAndPlay.ts`:

`createPassAndPlay(round, names)` → `beginTurn` → `finishTurn(answers)` → ... → `passAndPlayResults`.

The screen is `app/pass.tsx`: who is playing (2 to 4, names optional), a "Pass the phone to Ann" handoff before each turn, and the results. The timer is the one from Settings. Quitting a turn ends the game for everyone. The game is kept in memory only, so closing the app ends it.

### Turn-based matches

Signed-in players are matched with random opponents. There are two modes, each with its own queue. The player chooses the mode, never the opponent.

| Mode | Seats | Begins |
| --- | --- | --- |
| **1v1** | 2 | As soon as a second player joins. |
| **Group** | 4 | When the fourth player joins, or after 2 minutes with 2 or 3. |

1. **Find.** The player is seated in the oldest waiting match of the mode they picked, or a new one is opened with a fresh letter and categories.
2. **Wait.** The match waits up to 2 minutes for players. It begins as soon as every seat is taken, or after 2 minutes with whoever has joined. If nobody else joined, it is cancelled and the player is told: "Sorry, no players are available right now. Try again in a few minutes."
3. **Play.** Once the match has begun, each player plays the round whenever they like. Starting reveals the letter and categories; one round per player.
4. **Finish.** When every player has played, the server compares the answers and stores each score and rank.

| Deadline | Length | What happens |
| --- | --- | --- |
| Time to fill | 2 minutes from when the match was opened | The match stops taking players. With two or more it begins with those; with one it is cancelled. |
| Time to start | 24 hours from joining | The player forfeits: they score 0 and the match goes on without them. |
| Time to answer | 15 minutes from starting | The same. This is the 3:00 round plus room for signing, which stops the clock. |

Nothing runs on a schedule: a match is cancelled or finished the next time one of its players asks about it. A player can have 5 matches going at once.

The screen is `app/match.tsx`. It shows the countdown while the match looks for players (reading the match again every 3 seconds), the button to start the round once it has begun, and then the wait for the others (every 15 seconds) and the results. When a round ends, this screen sends the answers; if that fails, the answers stay on the phone and a "Send again" button is shown. A round that is opened again carries on with the time the server says is left. The player's matches are listed on the Multiplayer screen.

| Route | What |
| --- | --- |
| `POST /api/matches/find` `{ mode }` | `mode` is `"1v1"` or `"group"`. Joins the waiting match of that mode, or opens one. |
| `GET /api/matches/list` | The caller's last 20 matches, newest first. |
| `GET /api/matches/detail?id=` | One match. Everyone's answers, once it is finished. |
| `POST /api/matches/start` `{ matchId }` | Reveals the round and starts the caller's clock. Refused with `still_filling` while the match is waiting for players. Calling it again returns the same round and deadline. |
| `POST /api/matches/submit` `{ matchId, answers }` | Stores the caller's answers. Finishes the match if they were the last to play. |
| `POST /api/push/register` `{ token, platform }` | This phone gets the caller's match notifications (see Notifications). |
| `POST /api/push/unregister` `{ token }` | It stops. |

### Nothing is scored on the phone

All routes need a signed-in caller. The app sends answers only; which answers are accepted, every point and every rank are worked out on the server. Clients have no access to the `matches` and `match_players` tables at all, so:

- the letter and the categories stay hidden until a player starts their round,
- other players' answers stay hidden until the match is finished,
- other players are shown by display name and seat; account ids never leave the server.

Seating is one database transaction (`join_match`), so two players cannot take the same seat. `/api/hints/spend` refuses a hint for the letter and categories of a match round the player has started and not submitted.

Code: `src/game/{multiplayer,passAndPlay}.ts` (rules), `src/server/{matches,matchStore,matchRoutes}.ts`, `app/api/matches/`, `src/services/matches.ts` (app side), `app/{multiplayer,pass,match}.tsx` and `src/multiplayer/text.ts` (screens and their wording), `supabase/migrations/20261230000100_matches.sql`.

### Setup

Apply the migrations and redeploy the server. There are no new environment variables for matches themselves.

```bash
npx supabase db push
```

### Notifications

A player is told on their phone when a match they are in **has begun** and when its **results are in**. A tap opens that match.

- **Asking.** The system's permission question appears the first time a player looks for a match, not at app start. Saying no changes nothing else.
- **Which phone.** The app gives its Expo push token to `POST /api/push/register`; the server keeps it in `push_tokens`, which clients cannot read. A token follows whoever is signed in on that phone, and sign-out takes it back (`POST /api/push/unregister`).
- **When.** Nothing runs on a schedule, so a notification goes out when a player's request finds the match in its new state: the last seat taken, the time to fill run out, the last answers sent. Each is sent once (`begun_notice_at` and `finished_notice_at` on the match), and never to the player whose request it was, because they are looking at it.
- **If sending fails,** the match goes on. Notifications are a courtesy; the Multiplayer screen is the record.
- **Not on web**, and not in a build made before `expo-notifications` was added.

Code: `src/server/{push,pushStore,pushRoutes}.ts`, `app/api/push/`, `src/services/push.ts` and `src/hooks/useMatchNotifications.ts` (app side), `supabase/migrations/20261230000200_match_notifications.sql`.

Setup, after the migration above:

1. **iOS.** Run `npx eas-cli@latest build --platform ios` and answer yes when it offers to set up push notifications and make an Apple Push Notifications key. The provisioning profile is made again with the push capability.
2. **Android.** Push goes through Firebase Cloud Messaging:
   1. In the Firebase console, add Firebase to the Google Cloud project and add an Android app with the package `com.t3hg33k.samesame`.
   2. Download `google-services.json`, put it in the project folder and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`. This file can be committed.
   3. In Project settings, Service accounts, generate a new private key. Keep that file out of git. Upload it with `npx eas-cli@latest credentials` (Android, production, Google Service Account, FCM V1).
3. **Build.** `expo-notifications` is native code, so both platforms need a new build.
4. **Optional.** If "enhanced security for push notifications" is turned on for the project at expo.dev, make an access token there and set `EXPO_PUSH_ACCESS_TOKEN` on the server (sensitive).

### Known limits

- **The clock is only loosely enforced.** The server refuses answers more than 15 minutes after a round was started, not after 3:00, because signing stops the clock on the phone.
- **Answers are not checked against the category**, as in the Daily Letter: any real word that starts with the letter scores.
- **Turn-based matches have not been played against a real database yet.** The rules are tested with an in-memory store; the migration and the match screen still need a run on a device after `supabase db push`.
- **A notification can be late.** If every player has left the app when the time to fill runs out, nobody is told the match has begun until one of them opens it. A scheduled job would fix that.
- **Notifications have not been tried on a device yet.** They need the push credentials above and a new build.
- **Opponents are random.** There are no invites, friends or rematches yet.
- **Two queues share the players.** Someone waiting for a 1v1 and someone waiting for a group are never matched with each other.
- **A deleted account leaves its matches.** The player's seat and answers go with the account; a finished match keeps the other players' stored scores.

## Tablets

On a tablet everything is drawn larger: text, buttons, Marley and the width of the page. A screen whose short side is 600 dp or more counts as a tablet. The scale runs from 1 up to 1.5 on a 13-inch iPad, and is set once when the app starts (`UI_SCALE` in `src/theme.ts`). Phones are not changed.

- Sizes in a style go through `scaled()` or the theme's `SPACE`, `RADIUS`, `TOUCH` and `CONTENT_WIDTH`. Font sizes are scaled inside `Text` and `TextInput`.
- The scale does not follow the window afterwards. An iPad app shrunk into Split View after it has started keeps the large sizes.
- Web stays at phone size. Set `EXPO_PUBLIC_UI_SCALE` (for example `1.47`) before `npx expo start --web` to see a tablet layout in a browser. The store screenshots in `store/screenshots/` were made this way.

## Architecture

```
app/                      Expo Router routes: one file per screen
  index.tsx               Home
  setup.tsx               Round Setup: letter, timer, then the round-start interstitial
  play.tsx                Play: timer with Marley docked beside it, 12 category rows
  results.tsx             Results: score and per-answer breakdown
  daily.tsx               Daily Letter
  leaderboard.tsx         Daily Letter leaderboard
  multiplayer.tsx         Multiplayer: pick a mode, see your matches
  pass.tsx                Pass and play
  match.tsx               One turn-based match
  learn.tsx               Learn to play
  account.tsx             Sign in, display name, delete account
  hints.tsx               Hint balance and packs to buy
  settings.tsx            Settings
  game-settings.tsx       Game Settings: timer, letters in play, default way to answer
  about.tsx               About and credits
  auth/callback.tsx       Where a browser sign-in returns to
  api/                    Server routes. They run on the server, never on the phone
src/
  game/                   Pure game logic and its tests. No React, no Expo.
  services/               What the app calls: Sign-Speak, Supabase, the API routes, purchases
  server/                 The logic behind the API routes, and its tests
  auth/                   Sign-in flows, session storage, the profile
  store/gameStore.ts      The one Zustand store: settings + current round
  opening/                Marley's opening and her signed lines
  components/             Shared parts of screens: CategoryRow, Timer, AslCapture, Mascot/ ...
  daily/, learn/, multiplayer/   Wording and rules for those screens
  data/                   Category bank and hint answers
  hooks/                  Countdown, reduce motion
  theme.ts                Light, dark and high-contrast palettes
  fonts.ts                Which font goes where. Use components/Text, not React Native's Text
supabase/migrations/      Database tables and functions
supabase/functions/       The Daily Letter day-end job
assets/                   Pictures and fonts bundled into the app
art/                      Full-size originals (not bundled)
scripts/                  Make the bundled pictures from the originals
store/                    App Store and Google Play screenshots
```

### Game logic (`src/game`)

Pure functions with injected randomness, so everything is unit-tested:

- `letters.ts` picks the round letter. Q, U, V, X, Y and Z are excluded by default; Settings changes the list.
- `categories.ts` deals 12 distinct categories from the bank.
- `answers.ts` normalizes answers (case, whitespace, accents). An answer counts only if it starts with the round letter and is made of real words.
- `words.ts` is the real-word check (see Real words).
- `scoring.ts` scores a solo round: `basicScorer` gives 1 point per valid answer.
- `daily.ts`, `dailyScoring.ts`, `rarity.ts`, `streak.ts` and `answerLog.ts` are the Daily Letter rules.
- `multiplayer.ts` and `passAndPlay.ts` are the multiplayer rules: an answer two players share scores nothing.
- `hints.ts` and `hintPacks.ts` hold the hint rules and what each pack is worth.
- `timer.ts` holds time formatting, the warning marks (60, 30 and 10 seconds) and timer phases.

### Sign-Speak services (`src/services`)

The clients were written from Sign-Speak's v1 documentation at <https://docs.sign-speak.com> (read on 2026-12-17 and 2026-12-18). There are two ways to recognize signing:

- **Realtime (the default).** A WebRTC session. The camera streams to Sign-Speak, interim text comes back while the player signs (`slr.transcript.delta`), and the final text follows when they stop (`slr.transcript.done`).
- **Clip upload (the fallback).** A background job: record a clip, upload it, then poll until it completes. Used when `EXPO_PUBLIC_SIGN_SPEAK_CLIP_UPLOAD=1`, when the build has no WebRTC (Expo Go), and for the mock service.

| File | Interface | API |
| - | - | - |
| `signSpeakRealtime.ts` | `startRealtimeSession(...)` gives `begin()`, `finish()` and `close()`, and reports the transcript, each finished attempt and the session ending | `POST /realtime/calls` with the SDP offer and the client secret, then JSON events on the `sign-speak-events` data channel |
| `realtimeTranscript.ts` | Builds one attempt's transcript from the events: every utterance and every final segment, in order | None |
| `realtimeSessionConfig.ts` | The fixed session config, shared with the server route | None |
| `webrtc.ts`, `webrtc.native.ts` | The camera and `RTCPeerConnection` on web (the browser) and on iOS and Android (`react-native-webrtc`) | None |
| `signSpeak.ts` | `recognize(video): Promise<{ text, confidence? }>` | `POST /sign/translations` with the clip as base64, then `GET /sign/translations/{id}` |
| `signSpeakMock.ts` | Mock recognizer | None |
| `index.ts` | Chooses proxy, direct (development only), mock, or a configuration error | None |

How a realtime session runs:

- **What is sent where.** The app token goes to our server only. The client secret goes to Sign-Speak only. The secret key never leaves the server.
- **Camera.** The front camera at 640x480 and 30 frames a second (requested as `ideal`, on web and native), with no audio. Sign-Speak's FAQ recommends about 640x480 over 1080p: recognition is several times faster and accuracy holds up.
- **One session per answer.** The session is closed when the answer is submitted, when the signing screen closes (which includes Cancel and the round ending), when the app goes to the background, and after 20 seconds connected with nothing being signed.
- **Attempts.** One attempt is one `slr.start` ... `slr.stop` utterance. The app sends `slr.stop` itself when the transcript goes quiet; Sign-Speak then sends the final text. Redo sends `slr.stop` and `slr.start` and ignores what the dropped utterance still sends (there is no cancel event, so a dropped utterance may still be billed).
- **Error log.** In a development build, any error the signing flow catches is printed with its name, message and stack on lines starting `[sign-speak] error in`, and a one-line summary is added to the error sheet. Production builds show only the plain-language message.
- **Event log.** In a development build, every raw event of a session is printed to the Metro terminal on a line starting `[sign-speak rt]`, with the time since the session started, the clock time, the direction and the untouched payload. Sign-Speak's docs do not say what an open, idle session costs, so none is left open.
- **Limits chosen here:** 30 seconds to connect, 1.5 seconds of unchanged transcript to finish an attempt, 10 seconds for one attempt at most, 15 seconds to wait for the final text (after which the text received so far is used).
- **No hint.** Realtime sessions take no `hint`, so the request cannot ask for a bare one or two word answer. The cleanup in `signedAnswer.ts` does that work alone.
- **Not documented, read defensively:** the layout of `error` events, and whether a browser can read the call URL (`Location` header) needed to hang up by request. If it cannot, closing the connection ends the call, which the docs allow.

Things Sign-Speak's docs do not specify for clip upload, where the app makes its own choice. Each is marked in the code:

- **Polling interval and timeout.** The app polls every second and gives up after 45 seconds. On timeout it asks Sign-Speak to cancel the job.
- **Confidence floor.** Sign-Speak returns a 0 to 1 score that it describes as "not a calibrated probability". A read under 0.65 (`CONFIDENCE_FLOOR` in `src/game/signedAnswer.ts`) is not used: the player sees "Didn't catch that" with Try again and Type instead. This number needs tuning on real play.
- **Signed answers.** Only the final text of an attempt (`slr.transcript.done`) can become an answer; interim text is a live preview. The final text is normalized (lowercase, punctuation stripped, repeated words collapsed, fingerspelled letters joined) and must start with the round letter. See `judgeSignedAnswer`.
- **Video format.** iOS records `.mov` and Android records `.mp4`. The docs only show MP4. If Sign-Speak cannot read a clip, the app reports it and offers typing.
- **Single words and fingerspelling.** The API has no single-word or fingerspelling output mode, and the docs do not mention fingerspelling. It often wraps the answer in a phrase ("The car." for "car") or returns spelled letters ("C-A-R"). The app handles this in two parts, both in `src/game/signedAnswer.ts`:
  - A `hint` on the request says the signer is giving a one or two word answer starting with the round letter, possibly fingerspelled, and asks for only those words.
  - The returned text is cleaned before it is used: punctuation is removed, fingerspelled letters are joined, and leading articles are dropped. One or two words are accepted as the answer. From a longer phrase, the answer is the single word that starts with the round letter. If there is no such word, or more than one, it is a failed read and the player is asked to sign again.

Both clients have been tested against scripted responses that follow the documented shapes. These tests do not call the live API.

### ASL input (`AslCapture`)

**Realtime** (`AslRealtimeCapture.tsx`): there are no record buttons. Pressing Sign opens the signing view, which starts the camera and the session at once; recognition starts as soon as Sign-Speak admits the session.

- **Live transcript.** Under the video, **Recognized so far** shows the locked text followed by the part that may still change. Under that, **Your answer** shows the cleaned answer that would be submitted.
- **Submitting.** The answer is submitted when the transcript has not changed for about 1.5 seconds, when the player presses **Submit**, or 10 seconds after recognition started. The final text goes through the cleanup described above. There is no review step.
- **Redo** clears the transcript and starts a fresh attempt on the same session, without reconnecting. If the session has already closed, it reconnects.
- **Cancel** closes the session and returns to the round.
- If no one or two word answer can be picked out, the view says so and stays connected for **Redo**.

**Clip upload** (the fallback, in `AslCapture.tsx`): record a clip (up to 8 seconds, no audio) → recognize → submitted, with the same cleanup. While the clip is being recognized, a **Submission status** box shows where it is (clip ready, sent, waiting in line, recognizing, answer received) with a running seconds count.

**The round timer is paused while the signing screen is open** and resumes when it closes, so camera and recognition time does not count against the player. The timer shows "Paused" meanwhile.

| Problem | What the player sees |
| - | - |
| Camera permission denied | Sleepy Marley, an explanation, **Allow camera** or **Try again**, **Open Settings**, and **Type instead** |
| App sent to the background while signing | The session is closed and the camera released. On return: a note and **Start signing** |
| Network failure, timeout, API error | Sleepy Marley, a plain-language message, **Try again**, and **Type this answer instead** |
| Low confidence | Nothing is submitted. The player sees "Didn't catch that" with **Try again** and **Type instead**; Marley shows `retry` |
| No camera recording (web, clip upload only) | Sleepy Marley, a message and **Type instead**. Realtime works on web. |

When an answer falls back to typing because of a failure, the reason is shown on that category's row.

### Marley, the mascot (`src/components/Mascot`)

`<Mascot state size animated />` shows one illustration per state.

| State | Shown when | Motion | Screen reader label |
| - | - | - | - |
| `idle` | Nothing else applies | Slow bob, looping | Marley is watching |
| `thinking` | ASL recognition is running | None | Marley is thinking |
| `success` | A valid answer (typed or signed); a good score, 8 of 12 or more | Bounce | Marley is celebrating |
| `retry` | A wrong-letter answer; low confidence or failed recognition; a score below that | Small shake | Marley says try again |
| `alert` | Round start; 30 seconds or less remaining | Quick pulse | Marley is alert |
| `sleepy` | Empty and error states | None | Marley is sleepy |

States crossfade over 150 ms. Animations use `react-native-reanimated`. When the OS reduce-motion setting is on (read with `AccessibilityInfo`), nothing animates and the image simply swaps.

The rules that pick a state are pure functions in `mascotState.ts` (`mascotForPlay`, `reactionForAnswer`, `mascotForRecognition`, `mascotForScore`) and are unit-tested. During play the order is: thinking, then a success or retry reaction (1.2 seconds), then the timer alert, then idle.

Where Marley appears:

- **Opening:** each time the app is opened at Home. She walks down her hill, sits up, waves hello and signs "Ready to play?" under a Let’s go! button, then holds her arms open, palms up. Let’s go! uncovers Home. See below.
- **Home:** looking over the Play bone with her paws on it, both tilted a little, under the logo (`assets/logo.png`). Home has its own picture of her (`menu.png`, listed in `menuArt.ts`), which `prepare-mascot.py` does not make.
- **Round start:** a full-screen interstitial with Marley on alert and the letter in large type. It lasts about 2.5 seconds. Tap to skip. The round timer starts when it closes.
- **Play:** 60 dp, in the header under the letter and the timer. As time passes she slides slowly from under the letter to a bone at the end of the line, as a still picture (`src/components/BoneTimer.tsx`). When time runs out she jumps on it and eats it, which takes 1.3 seconds (`EAT_MS`; left out with reduce motion). Then she signs "Time's up!" in a pop-up over the game (`src/components/TimesUpModal.tsx`), about 3 seconds, tap to skip, and the app moves on. Finish round skips both. She stands still while the clock is paused. How to play shows the same header.
- **ASL capture:** beside the timer. She is never drawn over the camera preview.
- **Results:** large, signing "Congratulations!" for a good score (`GOOD_SCORE` in `mascotState.ts`, 8 of 12) and "Nice try!" below that, with the words under her. A tap plays it again (`src/components/ScoreMarley.tsx`).
- **Empty and error states:** the shared `EmptyState` component (sleepy Marley, a message, an action button). Used for camera permission denied, recognition and network failures, no camera on web, and a category bank too small to deal a round.

#### Back buttons

Every screen except the opening and Home has a back button in its header. They use `src/components/HeaderBack.tsx`, set in `app/_layout.tsx`, which also turns off the glass pill iOS 26 puts behind header buttons. During play, back asks first, then forfeits the round: nothing is scored and the app goes to Home. Android's system back and the Quit round button do the same. On Results, back goes to Home.

#### The background

Marley's hill is behind every screen (`src/components/HillBackground.tsx`). It is a still picture, not the live drawing the opening uses. The theme's background colour is laid over it (`HILL_WASH` in `src/theme.ts`) so text keeps 4.5:1 contrast on every part of it. High contrast leaves the hill out. Muted text that is not on a card uses `textOnHill`.

The pictures are in `assets/hill/`: `hill.jpg` for phones and tablets, `hill-wide.jpg` for web. After changing `src/opening/hill.js`, make them again (needs Chrome or Edge):

```bash
node scripts/make-hill.mjs
```

#### Art pipeline

Every picture of Marley is drawn by the same code as the opening (`src/opening/marley.js`), so she looks the same everywhere. The originals live in `art/marley-source/` (1536 px, transparent). `scripts/prepare-mascot.py` writes 660 px copies, reduced to 256 colours so the app stays small to download, with metadata stripped to `assets/marley/`, and regenerates `src/components/Mascot/mascotImages.ts`. If a state has no image, the generated manifest points that state at the `marley.png` portrait instead. Run it after changing the art (it needs Python 3, Pillow and imagequant):

```bash
python3 scripts/prepare-mascot.py
```

The app icon is the picture `art/app-icon-source.jpg` (2048 px), cropped in slightly to leave less space around the edges, at 1024 px for iOS (`assets/app-icon.png`). Android crops icons to a circle or other shape, so `assets/android-icon-foreground.png` has the logo and Marley smaller and closer to the middle, on the same teal as `backgroundColor` in `app.json`. The splash (`assets/splash.png`) is that layout in a ring. It is 188 dp wide on Android, which hides everything outside a 192 dp circle. The browser tab icon (`assets/favicon.png`) is a close crop of Marley, because the logo cannot be read that small.

#### The opening (`src/opening`)

`Opening.tsx` covers the app from the root layout until Let’s go! is pressed. A tap anywhere before the button appears skips to it. Links straight to another screen do not show it. The splash screen stays for at least a second before it (`SPLASH_MS`) while the scene loads behind it, paused; Marley starts walking when the splash screen goes.

`OpeningScene.tsx` is an Expo DOM component, so on iOS and Android it runs in the web view that comes with the `expo` package. `scene.js` sets the order and timing, `hill.js` paints the hill, `marley.js` draws Marley, `pics.js` holds her pictures, `bone.js` the bone behind the Let’s go! button (the same picture as `assets/buttons`), `fonts.js` the letters the scenes need, and `signs.js` her hand movements. A scene runs in its own web page on phones, so it cannot use the app's fonts or image files; that is why these are stored as data. With reduce motion on, the walk is left out.

**Over-the-air updates:** publish with `--platform ios` and `--platform android`, not `--platform all`. With `web.output` set to `server`, an export that includes web puts this component's script in `dist/client/`, where the phone update does not find it.

"Ready to play?" and the open arms after it are recorded from a video of someone signing them (`readyMotion.js`). Her "Hello" is posed by hand in `signs.js`.

**Marley's game lines.** `MarleyLine` shows just Marley, with no background, signing one line: `<MarleyLine line="good" style={{ height: 320 }} onDone={...} />`. The lines are listed in `lines.js`: `time` ("Time's up!"), `good` ("Good job!"), `congrats` ("Congratulations!"), `niceTry` ("Nice try!") and `thanks` (the thank-you to Sign Speak). About plays `thanks` when it opens, and again on a tap. The pop-up at the end of a round plays `time`. Results plays `congrats` or `niceTry`. No screen uses `good` yet. `congrats` and `niceTry` are also recorded from videos of someone signing them (`congratsMotion.js`, `niceTryMotion.js`). `lineScene.js` sets the timing, and `lines/` holds the hand movements recorded from video.

While it runs, the app uses Sign-Speak only to recognize the player's own signing. It does not call the sign generation API. That API was used during development: the hand movements for `time`, `good` and most of `thanks` were tracked from clips it generated. The clips themselves are not in the app.

### Accessibility

The audience includes Deaf and hard-of-hearing players. The app has no audio cues.

- Timer warnings and round end are visual: the timer changes colour, label and border; Marley goes on alert and a warning banner appears under the timer; a "Time's up!" pop-up opens over the game when time runs out; Results opens with a full-width banner when the player finished the round. Haptics back these up and can be turned off.
- State is never shown by colour alone. Valid, invalid and selected states also carry a symbol or text.
- Touch targets are at least 52 dp. Text scales with the system font size.
- Controls have screen reader labels, roles and states. Timer warnings are also announced to screen readers.
- Easy-read font, in Settings, shows all text but the logo in Lexend.
- High contrast follows the system setting (Increase Contrast on iOS, high-contrast text on Android) and can be forced on in Settings. Light and dark themes follow the system unless Light mode or Dark mode is chosen in Settings, Appearance.

## Next steps

- **Multiplayer on devices.** Pass and play, turn-based matches and their notifications are built (see Multiplayer). Turn-based matches and notifications still need testing with real players on real phones.
- **Invites, friends and rematches.** Opponents are random only.
- **Answers that fit the category.** Made-up words are refused, but nothing checks that a real word fits its category. Options: word lists per category, or player voting.
- **Harden the proxy.** The shared app token is readable from the app, and the rate limit is per server instance. Add per-user sign-in or App Attest / Play Integrity, and a shared rate-limit store.
- **Test realtime signing widely** on a range of iOS and Android devices and browsers. Tune the confidence threshold and check fingerspelling. Then remove the clip-upload path (the `sign/translations` proxy routes, `EXPO_PUBLIC_SIGN_SPEAK_CLIP_UPLOAD` and the clip code in `AslCapture.tsx`) in its own commit.
- **Realtime concurrency.** Sign-Speak allows 2 live sessions per account by default. Ask for more before multiplayer.
- **Pause abuse.** The timer is paused for as long as the signing screen is open, so a player could open it just to stop the clock. Consider pausing only while recording and recognizing, or capping the pause.
