# Same-Same

A mobile word game in the style of Scattergories, with ASL input. Roll a letter, get 12 categories, and answer each one before the timer runs out. Type your answers or sign them to the camera. Marley, a fawn Akita, is the mascot.

## Credits

- Built by GENEVIEVE Technology
- Written by Jesse Ragsdale
- Co-written with Jena White and Rachel Schulbaum
- Created for the Sign-Speak Hackathon

Marley is based on the creator's dog.

## Setup

Requires Node 22.13 or later. On Node 20 the dev server crashes on start (`Promise.withResolvers is not a function`). With nvm, run `nvm use` in the project folder; `.nvmrc` selects Node 22.

```bash
npm install
cp .env.example .env    # optional: connect Sign-Speak (see below)
npx expo start
```

Then open the app in Expo Go, an iOS simulator or an Android emulator. With nothing set in `.env`, the app runs on the mock Sign-Speak service, so a whole round is playable out of the box.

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
| `EXPO_PUBLIC_SIGN_SPEAK_MODEL` | App | Optional. Recognition model. Default `iris.5.glance`. |

`.env` is in `.gitignore`. Do not commit it.

### Why there is a proxy

Sign-Speak issues **secret keys only**, and a secret key must not ship inside an app. Every `EXPO_PUBLIC_` variable is bundled into the client app, where anyone who has the app can read it. So the app reaches Sign-Speak in one of these ways:

| Build | Configuration | What happens |
| - | - | - |
| Any | `EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL` set | The app calls the proxy. No key is in the app. |
| Development | No proxy URL, `EXPO_PUBLIC_SIGN_SPEAK_API_KEY` set | The app calls Sign-Speak directly and logs a warning. |
| Development | Neither set | The mock service is used. |
| Production | No proxy URL | Signing is refused with a configuration error; players can still type. The direct key is not read, and the bundler leaves it out of the build. |

The "Use mock service" setting overrides all of these.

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

`web.output` is set to `"server"` in `app.json`, which API routes require.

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

## Architecture

```
app/                      Expo Router routes: screens, plus one API route
  api/signspeak/[...path]+api.ts   Sign-Speak proxy (server only)
  index.tsx               Home
  setup.tsx               Round Setup: letter, timer, then the round-start interstitial
  play.tsx                Play: timer with Marley docked beside it, 12 category rows
  results.tsx             Results: score and per-answer breakdown
  settings.tsx            Settings
  about.tsx               About and credits
src/
  game/                   Pure game logic and its tests. No React, no Expo.
  services/               Sign-Speak recognition client and its mock
  server/                 Proxy logic used by the API route, and its tests
  store/gameStore.ts      The one Zustand store: settings + current round
  components/             CategoryRow, Timer, InputModeToggle, AslCapture, EmptyState,
                          RoundStartInterstitial, Mascot/
  data/categories.json    Category bank
  hooks/useCountdown.ts   Wall-clock countdown
  theme.ts                Light, dark and high-contrast palettes
assets/marley/            Marley's art at 512px (bundled)
art/marley-source/        Full-size originals (not bundled)
scripts/prepare-mascot.py Resizes the art and regenerates the image manifest
```

### Game logic (`src/game`)

Pure functions with injected randomness, so everything is unit-tested:

- `letters.ts` picks the round letter. Q, U, V, X, Y and Z are excluded by default; Settings changes the list.
- `categories.ts` deals 12 distinct categories from the bank.
- `answers.ts` normalizes answers (case, whitespace, accents). An answer counts only if it starts with the round letter.
- `scoring.ts` defines the `Scorer` interface. `basicScorer` gives 1 point per valid answer. A scorer receives every player's answers at once, so multiplayer rules such as duplicate cancellation can be added without changing callers. The tests include a sample duplicate-cancelling scorer.
- `timer.ts` holds time formatting, the warning marks (60, 30 and 10 seconds) and timer phases.

### Sign-Speak services (`src/services`)

The client was written from Sign-Speak's v1 documentation at <https://docs.sign-speak.com> (read on 2026-12-17). Recognition is a background job: create the job, then poll until it completes.

| File | Interface | API |
| - | - | - |
| `signSpeak.ts` | `recognize(video): Promise<{ text, confidence? }>` | `POST /sign/translations` with the clip as base64, then `GET /sign/translations/{id}` |
| `signSpeakMock.ts` | Mock recognizer | None |
| `index.ts` | Chooses proxy, direct (development only), mock, or a configuration error | None |

Things Sign-Speak's docs do not specify, where the app makes its own choice. Each is marked in the code:

- **Polling interval and timeout.** The app polls every second and gives up after 45 seconds. On timeout it asks Sign-Speak to cancel the job.
- **Low confidence.** Sign-Speak returns a 0 to 1 score that it describes as "not a calibrated probability". The app treats anything under 0.6 as low (`LOW_CONFIDENCE_THRESHOLD`). This number needs tuning on real clips.
- **Video format.** iOS records `.mov` and Android records `.mp4`. The docs only show MP4. If Sign-Speak cannot read a clip, the app reports it and offers typing.
- **Single words and fingerspelling.** The API has no single-word or fingerspelling output mode, and the docs do not mention fingerspelling. It often wraps the answer in a phrase ("The car." for "car") or returns spelled letters ("C-A-R"). The app handles this in two parts, both in `src/game/signedAnswer.ts`:
  - A `hint` on the request says the signer is giving a one or two word answer starting with the round letter, possibly fingerspelled, and asks for only those words.
  - The returned text is cleaned before it is used: punctuation is removed, fingerspelled letters are joined, and leading articles are dropped. One or two words are accepted as the answer. From a longer phrase, the answer is the single word that starts with the round letter. If there is no such word, or more than one, it is a failed read and the player is asked to sign again.

The real client has been tested against scripted responses that follow the documented shapes. It had **not** been run against the live API when this was written.

### ASL input (`AslCapture`)

Record a clip (up to 8 seconds, no audio) → recognize → submitted. As soon as Sign-Speak returns an answer of one or two words (after the cleanup described above) it is entered and the player is back on the category list. While the clip is being recognized, a **Submission status** box shows where it is (clip ready, sent, waiting in line, recognizing, answer received) with a running seconds count. There is no review step. To change a signed answer, sign again or switch that row to typing.

**The round timer is paused while the signing screen is open** and resumes when it closes, so camera and recognition time does not count against the player. The timer shows "Paused" meanwhile.

| Problem | What the player sees |
| - | - |
| Camera permission denied | Sleepy Marley, an explanation, **Allow camera** or **Open Settings**, and **Type instead** |
| Network failure, timeout, API error | Sleepy Marley, a plain-language message, **Try again**, and **Type this answer instead** |
| Low confidence | The answer is still submitted, with a note on that category's row to check it or sign again; Marley shows `retry` |
| No camera recording (web) | Sleepy Marley, a message and **Type instead** |

When an answer falls back to typing because of a failure, the reason is shown on that category's row.

### Marley, the mascot (`src/components/Mascot`)

`<Mascot state size animated />` shows one illustration per state.

| State | Shown when | Motion | Screen reader label |
| - | - | - | - |
| `idle` | Nothing else applies | Slow bob, looping | Marley is watching |
| `thinking` | ASL recognition is running | None | Marley is thinking |
| `success` | A valid answer (typed or signed); a score of 50% or more | Bounce | Marley is celebrating |
| `retry` | A wrong-letter answer; low confidence or failed recognition; a score under 50% | Small shake | Marley says try again |
| `alert` | Round start; 30 seconds or less remaining | Quick pulse | Marley is alert |
| `sleepy` | Empty and error states | None | Marley is sleepy |

States crossfade over 150 ms. Animations use `react-native-reanimated`. When the OS reduce-motion setting is on (read with `AccessibilityInfo`), nothing animates and the image simply swaps.

The rules that pick a state are pure functions in `mascotState.ts` (`mascotForPlay`, `reactionForAnswer`, `mascotForRecognition`, `mascotForScore`) and are unit-tested. During play the order is: thinking, then a success or retry reaction (1.2 seconds), then the timer alert, then idle.

Where Marley appears:

- **Home:** large, idle, animated, above the Play button.
- **Round start:** a full-screen interstitial with Marley on alert and the letter in large type. It lasts about 2.5 seconds. Tap to skip. The round timer starts when it closes.
- **Play:** 56 dp, docked beside the timer.
- **ASL capture:** beside the timer. She is never drawn over the camera preview.
- **Results:** large, by score.
- **Empty and error states:** the shared `EmptyState` component (sleepy Marley, a message, an action button). Used for camera permission denied, recognition and network failures, no camera on web, and a category bank too small to deal a round.
- **Watermark:** a faint silhouette (6% opacity) at the bottom corner of Home and Results. It has its own space at the end of the page, so it is never behind text.

#### Art pipeline

The originals live in `art/marley-source/` (2048 px, transparent). `scripts/prepare-mascot.py` writes 512 px copies with metadata stripped to `assets/marley/`, builds the watermark silhouette, and regenerates `src/components/Mascot/mascotImages.ts`. If a state has no image, the generated manifest points that state at the `marley.png` portrait instead. Run it after changing the art (it needs Python 3 and Pillow):

```bash
python3 scripts/prepare-mascot.py
```

#### No signing avatar

The app does not use Sign-Speak's avatar (sign generation) API, and nothing in the app shows an avatar signing. Sign-Speak is used only to recognize the player's own signing. The letter, categories, timer warnings and round end are shown as text, with Marley's reactions beside them.

### Accessibility

The audience includes Deaf and hard-of-hearing players. The app has no audio cues.

- Timer warnings and round end are visual: the timer changes colour, label and border; Marley goes on alert and a warning banner appears under the timer; Results opens with a full-width "Time's up!" banner. Haptics back these up and can be turned off.
- State is never shown by colour alone. Valid, invalid and selected states also carry a symbol or text.
- Touch targets are at least 52 dp. Text scales with the system font size.
- Controls have screen reader labels, roles and states. Timer warnings are also announced to screen readers.
- High contrast follows the system setting (Increase Contrast on iOS, high-contrast text on Android) and can be forced on in Settings. Light and dark themes follow the system.

## Next steps

- **Multiplayer.** Shared rounds, and a `Scorer` that cancels duplicate answers between players.
- **Answer validation.** Today an answer only has to start with the letter. Add checks that it fits the category (word lists, a dictionary, or player voting).
- **Deploy the proxy** (steps above) and set the proxy URL for production builds.
- **Harden the proxy.** The shared app token is readable from the app, and the rate limit is per server instance. Add per-user sign-in or App Attest / Play Integrity, and a shared rate-limit store.
- **Test against the live Sign-Speak API** on real iOS and Android clips. Tune the confidence threshold and check fingerspelling.
- **Pause abuse.** The timer is paused for as long as the signing screen is open, so a player could open it just to stop the clock. Consider pausing only while recording and recognizing, or capping the pause.
