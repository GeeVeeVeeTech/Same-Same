# Same-Same

A mobile word game in the style of Scattergories, with ASL input. Roll a letter, get 12 categories, and answer each one before the timer runs out. Type your answers or sign them to the camera. Marley, a fawn Akita, is the signing mascot.

## Credits

- Built by GENEVIEVE Technology
- Written by Jesse Ragsdale
- Co-written with Jena White and Rachel Schulbaum
- Created for the Sign-Speak Hackathon

Marley is based on the creator's dog.

## Setup

Expo SDK 58 asks for Node 22.13 or later. It was built and tested on Node 20.20, which works but prints a warning.

```bash
npm install
cp .env.example .env    # optional: add a Sign-Speak key (see below)
npx expo start
```

Then open the app in Expo Go, an iOS simulator or an Android emulator. With no key in `.env`, the app runs fully on the mock Sign-Speak services, so a whole round is playable out of the box.

| Command | What it does |
| - | - |
| `npx expo start` | Start the dev server |
| `npm test` | Run the Jest unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint (Expo config) |

Notes for testing ASL input:

- Simulators have no usable camera. With the mock service active, the capture screen shows a **Skip camera (mock result)** button so the recognize, review and accept flow can be tested anywhere.
- The web build cannot record video (an `expo-camera` limit), so signing falls back to typing there.
- The mock returns a word that starts with the round letter. Every fourth result is low-confidence, to exercise that path.

## Environment

| Variable | Purpose |
| - | - |
| `EXPO_PUBLIC_SIGN_SPEAK_API_KEY` | Sign-Speak API key. Empty means the mock services are used. |
| `EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL` | Optional. Base URL of your proxy. When set, the app sends no key. |
| `EXPO_PUBLIC_SIGN_SPEAK_MODEL` | Optional. Recognition model. Default `iris.5.glance`. |
| `EXPO_PUBLIC_SIGN_SPEAK_AVATAR` | Optional. Avatar id for Marley's signing. Default `default-female`. |
| `EXPO_PUBLIC_SIGN_SPEAK_AVATAR_MODEL` | Optional. Generation model. Default `slg.3.md`. |

`.env` is in `.gitignore`. Do not commit it.

### The key is public

**`EXPO_PUBLIC_` variables are bundled into the client app.** Anyone who has the app can read them. So:

- For development and the hackathon demo, use a Sign-Speak **publishable key** (`s8k_pk_...`) with a per-key quota. Sign-Speak's docs say publishable keys are for apps and secret keys (`s8k_sk_...`) must never ship in one. The app logs a warning in development if it sees a secret key.
- For production, put the key behind a small proxy server and set `EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL`. The client side of this path exists (`createProxySignSpeakClient` in `src/services/signSpeak.ts`); the server is not built. It needs to forward these paths to `https://api.sign-speak.com/v1` and add `Authorization: Bearer <secret key>`:
  - `POST /sign/translations`, `GET /sign/translations/:id`, `POST /sign/translations/:id/cancel`
  - `POST /sign/generations`, `GET /sign/generations/:id`, `POST /sign/generations/:id/cancel`

## Architecture

```
app/                      Expo Router routes (screens only)
  index.tsx               Home
  setup.tsx               Round Setup: letter, timer, then the round-start interstitial
  play.tsx                Play: timer with Marley docked beside it, 12 category rows
  results.tsx             Results: score and per-answer breakdown
  settings.tsx            Settings
  about.tsx               About and credits
src/
  game/                   Pure game logic and its tests. No React, no Expo.
  services/               Sign-Speak clients, mocks and the clip cache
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

Both clients were written from Sign-Speak's v1 documentation at <https://docs.sign-speak.com> (read on 2026-12-17). Both APIs are background jobs: create the job, then poll until it completes.

| File | Interface | API |
| - | - | - |
| `signSpeak.ts` | `recognize(video): Promise<{ text, confidence? }>` | `POST /sign/translations` with the clip as base64, then `GET /sign/translations/{id}` |
| `signSpeakAvatar.ts` | `signText(text): Promise<VideoSource>` | `POST /sign/generations`, then `GET /sign/generations/{id}` for the output video URL |
| `signSpeakMock.ts` | Mock recognizer | None |
| `signClipCache.ts` | Wraps an avatar service with a cache | None |
| `index.ts` | Chooses proxy, live or mock | None |

Things Sign-Speak's docs do not specify, where the app makes its own choice. Each is marked in the code:

- **Polling interval and timeout.** The app polls every second and gives up after 45 seconds for recognition (1.5 seconds and 120 seconds for generation). On timeout it asks Sign-Speak to cancel the job.
- **Low confidence.** Sign-Speak returns a 0 to 1 score that it describes as "not a calibrated probability". The app treats anything under 0.6 as low (`LOW_CONFIDENCE_THRESHOLD`). This number needs tuning on real clips.
- **Video format.** iOS records `.mov` and Android records `.mp4`. The docs only show MP4. If Sign-Speak cannot read a clip, the app reports it and offers typing.
- **Fingerspelling.** The docs do not mention it, so recognition quality for single fingerspelled words is unknown. The app sends the category and round letter as the API's `hint`.

The real clients have been tested against scripted responses that follow the documented shapes. They have **not** been run against the live API, because no key was available during development.

### ASL input (`AslCapture`)

Record a clip (up to 8 seconds, no audio) → recognize → review. The player can accept the text, edit it, sign again, or switch to typing. Nothing is submitted without the player confirming it.

| Problem | What the player sees |
| - | - |
| Camera permission denied | Sleepy Marley, an explanation, **Allow camera** or **Open Settings**, and **Type instead** |
| Network failure, timeout, API error | Sleepy Marley, a plain-language message, **Try again**, and **Type this answer instead** |
| Low confidence | A warning banner on the review step; the text is editable |
| No camera recording (web) | Sleepy Marley, a message and **Type instead** |

When an answer falls back to typing because of a failure, the reason is shown on that category's row.

### Marley, the mascot (`src/components/Mascot`)

`<Mascot state size animated />` shows one illustration per state.

| State | Shown when | Motion | Screen reader label |
| - | - | - | - |
| `idle` | Nothing else applies | Slow bob, looping | Marley is watching |
| `thinking` | ASL recognition is running | None | Marley is thinking |
| `success` | A valid answer; a confident recognition; a score of 50% or more | Bounce | Marley is celebrating |
| `retry` | A wrong-letter answer; low confidence or failed recognition; a score under 50% | Small shake | Marley says try again |
| `alert` | Round start; 30 seconds or less remaining | Quick pulse | Marley is alert |
| `sleepy` | Empty and error states | None | Marley is sleepy |

States crossfade over 150 ms. Animations use `react-native-reanimated`. When the OS reduce-motion setting is on (read with `AccessibilityInfo`), nothing animates and the image simply swaps.

The rules that pick a state are pure functions in `mascotState.ts` (`mascotForPlay`, `reactionForAnswer`, `mascotForRecognition`, `mascotForScore`) and are unit-tested. During play the order is: thinking, then a success or retry reaction (1.2 seconds), then the timer alert, then idle.

Where Marley appears:

- **Home:** large, idle, animated, above the Play button.
- **Round start:** a full-screen interstitial with Marley on alert and the letter in large type. It lasts about 2.5 seconds, or until the letter's signing clip ends if one is ready (8 seconds at most). Tap to skip. The round timer starts when it closes.
- **Play:** 56 dp, docked beside the timer.
- **ASL capture:** beside the timer, and beside the recognized text on the review step. She is never drawn over the camera preview.
- **Results:** large, by score.
- **Empty and error states:** the shared `EmptyState` component (sleepy Marley, a message, an action button). Used for camera permission denied, recognition and network failures, no camera on web, and a category bank too small to deal a round.
- **Watermark:** a faint silhouette (6% opacity) at the bottom corner of Home and Results. It has its own space at the end of the page, so it is never behind text.

#### Art pipeline

The originals live in `art/marley-source/` (2048 px, transparent). `scripts/prepare-mascot.py` writes 512 px copies with metadata stripped to `assets/marley/`, builds the watermark silhouette, and regenerates `src/components/Mascot/mascotImages.ts`. If a state has no image, the generated manifest points that state at the `marley.png` portrait instead. Run it after changing the art (it needs Python 3 and Pillow):

```bash
python3 scripts/prepare-mascot.py
```

#### Signing clips

- **What is signed:** the round letter (interstitial), each category at the start of play, the timer warnings, and the round end. `SignPanel` plays the clip beside a caption that always shows the same text.
- **Cache:** clips are cached by text, in memory and on disk (the app cache directory), so a repeated category is not generated again. Clips for a round are requested on the Round Setup screen, before the timer starts.
- **Fallback:** if a clip is not ready or generation fails, the caption is shown on its own.
- **Settings:** "Marley signs" turns the clips off.

**Limitation: Marley does not do the signing herself.** Sign-Speak's avatars are human signers chosen by id. Custom avatars exist only as partner likeness avatars arranged with Sign-Speak, and the API has no way to request a character style such as a fawn Akita. So the app plays the closest supported avatar (`default-female`) for the signing, and Marley appears as art beside it. Marley signing herself would need a custom avatar from Sign-Speak, or separate animation.

The mock avatar's clip (`assets/marley/placeholder-sign.mp4`) is a placeholder and does not show signing.

### Accessibility

The audience includes Deaf and hard-of-hearing players. The app has no audio cues.

- Timer warnings and round end are visual: the timer changes colour, label and border; Marley goes on alert and the signing panel shows the warning; Results opens with a full-width "Time's up!" banner. Haptics back these up and can be turned off.
- State is never shown by colour alone. Valid, invalid and selected states also carry a symbol or text.
- Touch targets are at least 52 dp. Text scales with the system font size.
- Controls have screen reader labels, roles and states. Timer warnings are also announced to screen readers.
- High contrast follows the system setting (Increase Contrast on iOS, high-contrast text on Android) and can be forced on in Settings. Light and dark themes follow the system.

## Next steps

- **Multiplayer.** Shared rounds, and a `Scorer` that cancels duplicate answers between players.
- **Answer validation.** Today an answer only has to start with the letter. Add checks that it fits the category (word lists, a dictionary, or player voting).
- **Proxy server.** Build the server described above and move the Sign-Speak key out of the app.
- **Test against the live Sign-Speak API** with a publishable key, on real iOS and Android clips. Tune the confidence threshold and check fingerspelling.
- **A custom Sign-Speak avatar** for Marley, if one can be arranged.
- **Intro pacing.** The signed run-through of the 12 categories plays while the timer counts down (it can be skipped). Consider starting the timer after it.
