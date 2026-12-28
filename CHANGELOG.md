# Changelog

All notable changes to Fuelstride are recorded here. Dates are dd/mm/yyyy.

## [Unreleased]

## [0.6.0] - 28/12/2026

### Added

- National average grocery prices from Stats NZ, once the server's operator has imported them. Many
  items now show a labelled estimate, though many still have none. This work is based on Stats NZ's
  data, via Figure.NZ, which are licensed by Stats NZ for reuse under the Creative Commons
  Attribution 4.0 International licence.
- Move a planned session to another day of the same plan week from Train, on both apps. Only days it
  can go to are offered, that day's fuel targets follow it, and you can undo it straight away.
- Weight, sleep and heart rate variability trends in Train on both apps, over 4 weeks, 3 months or
  a year. Days without a reading are left as gaps.
- A fitness and fatigue chart on Android, and today's form on both apps. The numbers now come from
  the server and count all your training, so they can be higher than iPhone showed before.
- After a workout, Today says what to eat and drink and by when, in amounts, and whether your next
  planned meal covers it. It steps down once the time passes or you say you have eaten. The coach
  and connected agents can read the same numbers.
- A review of each finished week: the headline, up to three more findings with their numbers, and one
  suggestion for the week ahead that opens meal planning or the coach. It waits on Today until you
  open it, then lives in Train, where you can go back through earlier weeks. The coach and connected
  agents can read it too.
- Today picks up a new workout as soon as it has synced, and when you come back to the app.

### Fixed

- The iPhone Shop header stays its normal height, so the supermarket choices stay visible.
- When no grocery item has a price, Shop and Today's Shop tile on both apps say "No estimate yet"
  instead of $0.00.
- Android goes back to sign in, and says why, when your sign-in has ended. Before, screens only
  offered "Try again".
- A shared or copied shopping list on Android says how many items have no price, as iPhone does.
- Android's readiness drivers say when there is no sleep, HRV or resting heart rate reading today.
- Both apps' privacy links open the privacy page the server publishes.
- The daily clean-up also runs shortly after the server starts, so frequent restarts no longer
  delay it.
- A workout that was not in your plan now counts as done on Today.
- iPhone charts now run from their lowest to their highest value, so changes are no longer
  flattened, and show their first and last dates.

### Known limits at 0.6.0

- Meal preferences and allergies can be edited on iPhone only; Android has no editor yet. Check
  ingredients and labels whatever the app says about allergies.
- Android can plan this week's meals only. It shows next week once it has been accepted elsewhere.
- Neither app can set a target weight. An existing one can be kept or removed.
- Android's setup questions still do not fill in a goal you already have. After a sign-in has ended,
  both apps take you through setup again.
- Stopping a training plan needs a connection and cannot be undone, and Done and Skip cannot be
  undone. Moving a session also needs a connection.
- Moving a session does not re-choose meals already planned, and a change the coach proposes is not
  held to the same limits on which day a session can go to.
- "I've eaten" and an opened weekly review are remembered on one phone only. A session marked done
  without a recorded workout gets no refuel card, and the on-device coach does not read the refuel
  numbers.
- Train's workout history stops at 50 workouts.
- Many grocery items still have no price, and there are none from Stats NZ until the server's
  operator imports them. A grocery list is a snapshot: after changing household size, add the week
  again.
- The iOS files attached to the GitHub release are unsigned. Apple Health's own permission does not
  work in LiveContainer.
- Not tried for real: these changes on a real phone, an Apple Health export from a real phone,
  connections to real provider accounts other than Garmin, real Gemini calls and answers from the
  on-device coach.

## [0.5.0] - 25/12/2026

### Added

- Stop a training plan you no longer want, from Train on both apps. Upcoming sessions go, and
  completed, skipped and recorded training stays.
- See and change your goal after onboarding, from Settings › Account and from Train, on iPhone and
  Android. Someone without a goal can add one. Saving changes that goal, never makes a second, and
  offers a new training plan.
- Fuel shows next week beside this week once you accept it, and its meals can be swapped and added
  to the grocery list.

### Fixed

- A target date, sport or weight target you remove from a goal is really removed, and changing the
  goal type drops a weight target left from before.
- Accepting next week's meals keeps this week's. Next week becomes this week by itself on Monday.

### Known limits at 0.5.0

- Meal preferences and allergies can be edited on iPhone only; Android has no editor yet. Check
  ingredients and labels whatever the app says about allergies.
- Android can plan this week's meals only. It shows next week once it has been accepted elsewhere.
- Neither app can set a target weight. An existing one can be kept or removed.
- Android's setup questions still do not fill in a goal you already have.
- Stopping a training plan needs a connection and cannot be undone, and Done and Skip cannot be
  undone.
- A grocery list is a snapshot: after changing household size, add the week again.
- An installed 0.4.0 iPhone app keeps showing this week after next week is accepted, but still says
  the new week is now your active plan.
- The iOS files attached to the GitHub release are unsigned. Apple Health's own permission does not
  work in LiveContainer.
- Not tried for real: these changes on a real phone, an Apple Health export from a real phone,
  connections to real provider accounts other than Garmin, real Gemini calls and answers from the
  on-device coach.

## [0.4.0] - 25/12/2026

### Added

- iPhone: edit dietary pattern, allergies, dislikes, cooking skill, weeknight time limit and
  household size, from "Generate the week" and from Settings › Account.
- iPhone: plan this week or next week.
- `npm run demo` starts a local server filled with half a year of an invented runner's data.
- A grocery list made from a meal plan buys for your household, and a recipe opened from a planned
  meal starts at the portions to cook. Meal cards and kilojoules stay one person's.

### Changed

- Energy and protein targets, meal plans and the coach use your recent synced weight (the last 30
  days), or your profile weight if there is none. Weight from a source you have not shared with AI
  never reaches the coach or your AI agents.
- Near a weight goal's target the daily change eases off instead of switching fully on or off.

### Fixed

- iPhone: when a sign-in expires the app goes back to the sign-in screen, instead of showing saved
  data with a "Try again" that could never work and no way to sign out.
- iPhone: signing in to an existing account shows your details and goal already filled in, instead
  of asking again and making a second goal.
- iPhone: the Shop total says how many items have no price, so it is not read as the whole list.
- iPhone: a training plan that starts mid-week counts its weeks from that day, and a finished plan
  says it is done.
- iPhone: weekly volume leaves out a week that is only partly loaded, readiness shows sleep to the
  minute, the plan proposal on Today ends its sentence, and changing supermarket no longer leaves a
  "Searching at" message over the list.
- iPhone: Today no longer says "Set a goal" to someone who has one, a new account shows "No data yet"
  in place of flat zero charts, and recipe tags read as words ("contains tree nuts").
- iPhone: long meal names wrap instead of being cut off.
- iPhone: a meal card's kilojoules say they are per serving.
- "Add week to grocery list" on both apps made an empty list, so Shop said there was none. The
  server now builds it from the stored meal plan.
- iPhone: scrolling in Coach puts the keyboard away, so you can leave the tab again, and going back
  to the "System" appearance no longer leaves a white title on a light screen.
- iPhone: "Pantry" and "Price book" on Shop could not be read in dark mode.
- A plan or meal week that fails unexpectedly no longer shows the server's own error text.
- Grocery lists show what the recipes need (1 tsp, 2 tbsp, 15 g) instead of rounding everything up
  to 100 ml or 50 g. Estimates still buy whole packs.
- Without a training plan, days say "No plan" instead of "Rest day", and the coach no longer advises
  rest because of it.
- Goals, grocery lists, coach conversations and proposals are listed newest first, so the apps no
  longer keep showing the oldest one.
- Nutrition targets count the training you have recorded, so a day with a run is no longer fed as a
  rest day when there is no plan.
- A weight goal whose target date has passed no longer stops nutrition targets, meal plans and the
  coach.
- A meal swap or meal plan that contains an allergen, a disliked food or breaks your dietary pattern
  can no longer be proposed or accepted.
- The coach and MCP show the same training load and readiness as the app, and compare whole weeks.
- A new training plan is built from today's readiness, not yesterday's.
- Average weekly load leaves out part weeks, and the load chart runs up to this week.
- Accepting a plan marks the sessions you had already recorded, and one session from two sources
  completes only one planned workout.
- Grocery estimates price counted items, such as bananas, by weight when that is the only price.
- The coach writes dates as dd/mm/yyyy and in plain text, which is what the apps show.
- A Gemini key that is not accepted now says to check the key.
- iPhone: a training plan, meal plan or list that no longer exists on the server now disappears
  instead of staying on screen from the cache under "Offline".
- iPhone: "Offline" appears only when the phone has no connection. A refresh that fails for another
  reason says the saved data could not be refreshed and offers Try again; nothing is claimed while
  it is still refreshing. Failed requests are written to the device log without personal data.
- Android: things that no longer exist on the server disappear too, and Train and Shop say they
  could not refresh only after a refresh has failed, with Try again.
- Training load now comes from heart rate, so synced runs no longer count as zero on the load chart,
  in readiness, in plans, for the coach and over MCP. Sessions without heart rate get an estimate.
- A new plan no longer says you have no training history when your workouts are in a source not
  shared with AI; it says which source was not used.
- `GET /v1/workouts` returns the newest workouts first and its cursor continues to older ones, so
  someone with more than 50 workouts sees their recent history and weekly volume, not their oldest.
- A workout with no distance (Garmin sends 0 for strength sessions) has no distance, including
  rows already stored, so the apps show its duration instead of "0 m".
- Training plan weeks count from 1. Plans and proposals already stored from 0 are served from 1.
- iPhone: "Generate the week" no longer generates from preferences that couldn't be checked with the
  server, and reviews the week it just made, not an older waiting one.

### Known limits at 0.4.0

- Meal preferences and allergies can be edited on iPhone only; Android has no editor yet. Check
  ingredients and labels whatever the app says about allergies.
- A grocery list is a snapshot: after changing household size, or if it was made empty before this
  release, add the week again.
- You cannot stop an active training plan or change your goal after setting up, Done and Skip
  cannot be undone, and accepting next week's meals replaces the current meal plan.
- The iOS files attached to the GitHub release are unsigned. Apple Health's own permission does not
  work in LiveContainer.
- Not tried for real: an Apple Health export from a real phone, connections to real provider
  accounts other than Garmin, real Gemini calls and answers from the on-device coach.

## [0.3.0] - 23/12/2026

### Added

- Server: connect Garmin with your own Garmin Connect Personal API key
  (`PUT /v1/connections/:provider/key`), off unless `GARMIN_PERSONAL_API_ENABLED=true`. The server
  syncs workouts, sleep, steps, energy, resting heart rate, HRV, VO2 max and body composition by
  itself. The Android app has no key screen yet.
- iPhone: connect Garmin with your own Garmin Connect key, in onboarding and in Settings ›
  Connections, with replacing the key and disconnecting.
- Server: privacy and terms pages at `/privacy` and `/terms`.
- `Connection.connectMethod` says how each source is connected; Android offers no Connect button
  where a key is needed.
- iPhone: import an Apple Health export (`export.zip`) from onboarding, Settings › Connections or
  the file import. It is read on the phone and works where Apple Health permission can't be asked,
  such as in LiveContainer. Android is not affected.

### Changed

- iPhone syncs steps, energy and heart rate from Apple Health as Health's own hourly figures.

### Fixed

- Steps, active energy and sleep are no longer added together when two sources report the same day
  or night.
- Steps and energy recorded by both an iPhone and an Apple Watch were added together.
- Sleep recorded by two trackers was added together.
- iPhone says when Apple Health is not available to this copy of the app, rather than offering to
  try again.

### Known limits at 0.3.0

- Garmin with your own key is off until the server's owner sets `GARMIN_PERSONAL_API_ENABLED=true`,
  has a key screen on iPhone only, and has not been tried with a real Garmin account. Garmin allows
  it for personal, non-commercial use only.
- The Apple Health export import has not been tried with a real export.
- The iOS files attached to the GitHub release are unsigned. Apple Health's own permission does not
  work in LiveContainer.
- Not tried for real: a Google sign-in on a phone, connections to real provider accounts, real
  Gemini calls and answers from the on-device coach.

## [0.2.0] - 23/12/2026

### Added

- Google sign-in on the server, Android and iPhone. The server runs the whole flow in a browser
  sheet and limits it to an allowed list of accounts (`AUTH_ALLOWED_EMAILS`); the apps need no
  Google SDK or client id. `GET /v1/auth/methods` tells the apps which sign-in options to show.
- iPhone on-device coach with Apple Foundation Models, used when AI is allowed and no server or
  personal AI key is set. It is read-only, works from the data already on the phone and keeps its
  conversation on the phone.

### Changed

- The iPhone and Android sign-in screens offer only what the server has switched on.
- iPhone Train's hero is drawn like the other tabs' banners; nothing should look different.
- The iOS workflow gives each test run its own freshly booted simulator.

### Fixed

- Connecting a cloud service on iPhone failed after the provider sent the person back to the app.
  Android now accepts only the connection results the server sends.
- iPhone Shop: the trolley tab colour, the price gap on a wrapped row and a hidden offline notice.

### Known limits at 0.2.0

- Google sign-in works on the owner's server for accounts on its allowed list only. Email codes are
  switched off there.
- The iOS file attached to the GitHub release is unsigned. It cannot be installed until it is
  signed, and Apple Health needs the HealthKit entitlement.
- Not tried for real: a Google sign-in on a phone, connections to real provider accounts, real
  Gemini calls and answers from the on-device coach.

## [0.1.0] - 22/12/2026

First release.

### Added

- Passwordless email sign-in (one-time codes, short-lived access tokens, rotating refresh tokens),
  account export and account deletion, with per-source AI consent.
- Server API (Hono on Node 22, Postgres with Drizzle migrations) covering training data, plans,
  nutrition, grocery lists and prices, coach chat, settings, jobs, personal access tokens and an
  MCP endpoint for a person's own agents.
- Health and training data from the phone health stores (Apple Health on iOS, Health Connect on
  Android), FIT/GPX/TCX file import, and optional cloud connectors for Oura, WHOOP, Polar, Withings,
  Google Health, Garmin and Strava. Each source's policy is enforced in the server: Strava data is
  display only, never used by AI or external agents, and kept for 7 days.
- Deterministic training analytics (load, readiness, plan validation), nutrition targets and
  validation from the Nutrient Reference Values for Australia and New Zealand, a seed recipe
  library, and a New Zealand grocery engine with pantry subtraction, unit pricing, own-price-book
  estimates and labelled Stats NZ national-average fallback. No supermarket scraping; hand-off is a
  search deep link per item.
- AI training plan and meal plan generators, receipt reading and the streamed coach with tool
  calls, on Claude and Gemini behind one interface. Agents only create proposals; the person
  accepts or rejects them. Each person can store their own encrypted Gemini or Claude key in the
  app.
- Native Android app (Kotlin, Jetpack Compose, Material 3) and native iOS app (Swift 6, SwiftUI,
  iOS 17+): onboarding, the five tabs (Today, Train, Fuel, Shop, Coach), Settings, the AI key
  screen, offline tick-off through an outbox, health sync and release build configuration.
- Design language version 2, "Two energies": the light paper and dark ink schemes, brand seed
  colours, expanded display type, custom tab glyphs and app mark, restyled onboarding, five tabs and
  Settings on both platforms. Android bundles Roboto Flex under the Open Font Licence.
- Hosting on the owner's Synology NAS at `https://fuelstride.marcusball.nz`, with release builds of
  both apps pointing at it and a deploy workflow that runs after the server image is published.
- Store submission packs for Android (`docs/store/android`) and iOS (`docs/store/ios`), the iOS
  privacy manifest and unsigned Release archive, privacy policy and terms drafts, the owner
  checklist, attributions and the deployment runbook.

### Known limits at 0.1.0

- The hosted server runs at `https://fuelstride.marcusball.nz`. Email sign-in is switched off there
  until an email sender is configured (`EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` in the NAS
  `.env`), so nobody can sign in yet.
- AI features need a Claude or Gemini key, on the server or per person in the app. No real Gemini
  call was made in this build; tests use fakes. The iPhone on-device coach is a later task.
- The iOS file attached to the GitHub release is unsigned. It cannot be installed until it is
  signed with an Apple developer identity, and Apple Health needs a signed build with the HealthKit
  entitlement.
- `docs/OWNER_CHECKLIST.md` lists the accounts, keys, approvals, declarations and public pages that
  only the owner can provide before a store release.

[0.6.0]: https://github.com/teihoata/fuelstride/releases/tag/v0.6.0
[0.5.0]: https://github.com/teihoata/fuelstride/releases/tag/v0.5.0
[0.4.0]: https://github.com/teihoata/fuelstride/releases/tag/v0.4.0
[0.3.0]: https://github.com/teihoata/fuelstride/releases/tag/v0.3.0
[0.2.0]: https://github.com/teihoata/fuelstride/releases/tag/v0.2.0
[0.1.0]: https://github.com/teihoata/fuelstride/releases/tag/v0.1.0
