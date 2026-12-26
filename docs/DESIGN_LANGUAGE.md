# Fuelstride design language (version 2: "Two energies")

Fuelstride is a cross between Material 3 Expressive and Apple's Liquid Glass, and it is meant to be
bold. Version 1 was correct and timid: pale mint, flat cards, polite type. Version 2 keeps every
rule that made it accessible and native, and turns the volume up.

> **Content is Material. Chrome is glass.**
> Content sits on opaque, tonal surfaces with expressive shape. Navigation and floating controls
> sit above it on glass. Glass never sits on glass, and content is never translucent.

> **Two energies.**
> **Stride** (electric green) is effort: training, readiness, movement. **Fuel** (ember orange) is
> food: energy, meals, shopping. **Dusk** (deep violet) is recovery: sleep, rest days, the coach's
> quiet moments. Every screen belongs to one energy, or shows two of them meeting.

The test for every screen, in this order:

1. **Squint test.** With your eyes half closed there is one obvious thing: one number, one
   headline or one action. If three things compete, it fails.
2. **Thumbnail test.** At the size of a postage stamp you can tell which tab it is by colour and
   shape alone.
3. **Ink test.** In dark mode the screen is mostly near-black, and the colour that is there glows.
4. Then every rule in §10 (accessibility). Bold never beats readable.

Both apps are fully native (SwiftUI and Jetpack Compose). The platform's own controls are used
wherever one exists. Tokens have one source in `design/` and are generated into Kotlin and Swift.

## 1. Colour

Colour is expressed only as **roles**. Screens never use a raw hex value.

### 1.1 The three energies

| Energy | Seed | Material family | Used for |
| --- | --- | --- | --- |
| Stride | `#00C48C` | `primary`, `onPrimary`, `primaryContainer`, `onPrimaryContainer` | Training, readiness, the main action on a screen |
| Dusk | `#6C4DF4` | `secondary` family | Sleep, rest and recovery, the coach |
| Fuel | `#FF6B2C` | `tertiary` family | Energy, meals, recipes, shopping |

- Each family is generated from its own seed with the **Fidelity** scheme variant of
  `@material/material-color-utilities`, so the colour on screen is recognisably the seed, not a
  greyed tonal cousin. The three families are assembled into one scheme.
- **Vivid, not pale.** Filled buttons, the tab blob, selected chips and anything else that is
  "filled" use the energy's **container** colour (the seed itself: `primaryContainer`,
  `secondaryContainer`, `tertiaryContainer`) with its `on…Container` text, in both schemes. The pale
  dark-scheme tones (`primary`, `secondary`, `tertiary`) are for text, icons and thin strokes on
  ink, never for a fill.
- `error` keeps Material's error family. The other roles are unchanged from version 1:
  `surface`, `onSurface`, `onSurfaceVariant`, `surfaceContainerLowest` … `surfaceContainerHighest`,
  `outline`, `outlineVariant`, `scrim`, `inverseSurface`, `inverseOnSurface`.

### 1.2 Ink and paper

- **Dark is the showcase.** Dark surfaces are **ink**: `surface` near `#0A0F0D` (tone 5 to 6, a
  trace of the Stride hue), containers stepping up to about `#1C2420` for
  `surfaceContainerHighest`. Colour on ink is used at full strength.
- **Light is paper, not white.** `surface` near `#FBF6EE` (warm), containers stepping down to about
  `#EDE6DA`. No pure white surfaces and no grey-green.
- Elevation is tone, never shadow.
- **Paper on ink, ink on paper.** Two things are meant to look like an object lying on the screen:
  the Shop tile on Today and the receipt. In the dark scheme they are paper (the light `surface`
  colour with dark text). In the light scheme the Shop tile is ink (`inverseSurface` with
  `inverseOnSurface` text), and the receipt is `surfaceContainerLowest` with an `outlineVariant`
  hairline following its edge, perforations included, so neither disappears into the page.

### 1.3 Energy fields

An **energy field** is a living gradient used behind hero areas. It is the one place a screen is
allowed to be a wash of colour. Fields are tokens, each with four colours for light and four for
dark, generated with the schemes:

| Field | Colours run | Used on |
| --- | --- | --- |
| `field.stride` | deep green → electric green → a lick of lime | Train, a normal training day on Today |
| `field.fuel` | deep red-orange → ember → gold | Fuel, Shop, a hard day on Today ("eat for it") |
| `field.dusk` | indigo → violet → a little rose | Rest days, sleep, Coach |
| `field.dawn` | Stride meeting Fuel through a warm middle | Onboarding, the app icon, the splash |

- A field's four colours are, in order: **deep**, **mid**, **vivid** (the energy's seed) and
  **highlight**. The deep and mid colours fill the leading and lower part of the field, where text
  goes. The vivid colour glows through the middle. The highlight is a small lick in the top-trailing
  corner and never has text over it.
- Text on a field uses `onField` (white on every field, in both schemes). Small text (anything
  below `statement`) sits only over the deep and mid colours and measures 4.5:1 against both with no
  scrim at all. Large text (`hero`, `heroSmall`, `statement`) may run over the vivid colour, helped
  by the scrim, and measures at least 3:1 there.
- The **scrim** is a smooth vertical gradient of black from 0% at the top of the text block to at
  most 35% at its bottom: never a flat band, never a visible edge, and never strong enough to turn
  the field brown or grey. If text does not pass with that, darken the field's deep and mid
  colours; do not thicken the scrim. The contrast test checks these pairs for every field in both
  schemes.
- Fields are content, not chrome. Glass may sit over a field; a field never sits on glass.

### 1.4 Data colours

Vivid, fixed sets with a light and a dark tone each, tested at 3:1 on every surface container, and
always paired with a label or a pattern:

- Heart-rate zones run **cool to hot**: Z1 blue, Z2 Stride green, Z3 gold, Z4 ember, Z5 hot
  magenta-red.
- Macros: protein Stride green, carbohydrate gold, fat rose.
- Sleep stages: awake gold, light sky blue, deep indigo, REM violet.
- Aisle colours (new), used by recipe cover art and the shopping list tabs: produce green, bakery
  wheat, dairy cream, meat terracotta, seafood steel blue, pantry amber, frozen ice blue, drinks
  aqua, household slate, other stone.

### 1.5 The "You" part

- Brand colour is the default on every platform. People can pick another Stride seed in
  Appearance (`brand`, `ocean`, `violet`, `rose`, `gold`); Fuel and Dusk stay fixed so the app keeps
  its meaning.
- On Android 12+ "Use my wallpaper colours" is a switch in Appearance, **off by default**. When on,
  the wallpaper drives the `primary` family only.
- Light and dark both ship and follow the system setting, with an override in Appearance.

## 2. Materials

| Layer | What goes there | iOS 26+ | iOS 17–18 | Android 12+ | Android 9–11 |
| --- | --- | --- | --- | --- | --- |
| Base | Screen background | `surface` or an energy field | same | same | same |
| Content | Cards, tiles, lists, charts, sheet content | `surfaceContainer*` or an energy family container | same | same | same |
| Chrome | Tab bar, top bar, action cluster, sheet header, toasts | Liquid Glass (`glassEffect`, `GlassEffectContainer`) | `.ultraThinMaterial` | backdrop blur (Haze) under a `surfaceContainer` tint at 72% | opaque `surfaceContainerHigh` |

- One `GlassSurface` component per app chooses the column. Screens never call glass or blur APIs
  directly.
- No opacity below 1 on a glass surface or its ancestors. No shadows on glass. Glass elements that
  sit together share one container.
- With "reduce transparency" on, in power saving, and in screenshot tests, chrome is opaque
  `surfaceContainerHigh`.

## 3. Shape

- Radii: `xs 8`, `sm 12`, `md 16`, `lg 28`, `xl 40`, `full 999`. Corners are continuous on iOS.
- **Hero cards** are asymmetric: `xl` on the top-leading and bottom-trailing corners, `lg` on the
  other two. One hero card per screen at most.
- Ordinary cards and sheets use `lg`. Buttons, chips and the tab bar are `full`.
- **Scallop**: a 12-lobed rounded "cookie" shape, used for the readiness badge, achievement marks
  and the selected day in a week strip. It is a token (`shape.scallop`) and a component.
- Pressing anything pressable **squashes** it to 96% with the `bouncy` spring and lets it spring
  back. Nothing else changes size on press.

## 4. Type

Type is the loudest part of the app.

- iOS: San Francisco. Hero and statement styles use the **expanded** width
  (`.fontWidth(.expanded)`) at heavy weight. No bundled fonts, except the few glyphs of
  Google Sans Medium that the "Continue with Google" button must use (D-40).
- Android: **Roboto Flex** (variable, Open Font Licence) is bundled in the design module and used
  for every style, with its width and weight axes set per style. Its licence file ships with it.
- New styles on top of the Material 3 scale:

| Style | Size / line | Weight | Width | Used for |
| --- | --- | --- | --- | --- |
| `hero` | 96 / 92 | 800 | expanded | The one number on a hero: readiness, a total |
| `heroSmall` | 72 / 70 | 800 | expanded | Second-rank numbers: kilojoules, pace, list total |
| `statement` | 40 / 42 | 800 | expanded | The spoken headline: "Hard day. Eat for it." |
| `eyebrow` | 12 / 16, +8% tracking, capitals | 700 | normal | Section labels above a number or a card title |

- The Material 3 scale stays for everything else, with heavier headings: `display*` and
  `headline*` at 700, `title*` at 600, `body*` at 400, `label*` at 600.
- Numbers use tabular figures everywhere. A number and its unit are set as one piece: the number in
  its style, the unit in `titleMedium` on the same baseline.
- Text scales to 200% without clipping. `hero` and `statement` stop growing at 130% and wrap; the
  layout stacks rather than truncates.
- A statement of two or more sentences breaks only between its sentences: "Hard day." on one
  line, "Eat for it." on the next. A single sentence that does not fit on one line ("Ask me about
  your week.") stays at full size and breaks into two balanced lines. Only when it still does not
  fit does the statement step down in size. One word is never left alone on a line.
- **Statements** are written, not generated: short, concrete, kind. "Easy day. Keep it easy."
  "Rest. You earned it." "Long run tomorrow. Carbs tonight." Never guilt, never a medical claim.

## 5. Spacing and layout

A 4-point grid: `4, 8, 12, 16, 24, 32, 48, 64`. Screen gutters are 20. Cards have 20 padding and 12
between them. Hero areas are full-bleed: they run under the status bar and the top chrome to the
screen edges. Touch targets are at least 48×48 dp (44×44 pt on iOS). Content scrolls under the
glass chrome with matching insets, and the last item can always scroll clear of the tab bar.

## 6. Motion and feedback

Motion has a job: it shows what changed, and it makes finishing something feel good.

- Springs only, from four tokens: `spatial.fast`, `spatial.default`, `effects.default`, and the new
  `spatial.bouncy` (damping 0.6, stiffness 400) for squash, tick-off, the tab blob and celebration.
- **Arrive.** When a screen first appears: hero numbers roll up from zero (`RollingNumber`), arcs
  and rings sweep to their value, bars grow from the baseline, each staggered by 40 ms. Once per
  visit, not on every recomposition or scroll.
- **Open.** A card opens into its detail screen as one shape (shared element / zoom transition).
- **Tick.** Ticking a grocery item strikes it through left to right with `bouncy`, slides it to the
  ticked group, and the total counts to its new value.
- **Done.** Marking a workout done sends one pulse through the hero field and fills the scallop
  badge. No confetti, no streak counters.
- **Field.** Energy fields drift slowly (one cycle in about 20 s). They stop when the app is in the
  background.
- With "reduce motion" on: no drift, no roll-up, no squash; changes cross-fade in 150 ms.
- Haptics: `selection` on tabs, toggles and pickers; a light tap on tick-off; `success` on Done and
  on ticking the last item; `warning` on destructive confirms. Never on scroll.
- Screenshot tests freeze time, so every image is the settled state.

## 7. Navigation and chrome

- Five tabs: **Today, Train, Fuel, Shop, Coach**.
- **Android**: a floating glass **pill** tab bar (`FloatingTabBar`), 64 dp high, inset 16 dp from
  the screen edges and the navigation inset, fully rounded. The selected tab shows its glyph and
  its label inside a blob filled with that tab's energy colour; the others show the glyph only
  (each still has its label for TalkBack). The blob slides and stretches between tabs with
  `bouncy`. On wide screens it becomes a floating rail on the leading edge.
- **iOS**: the system `TabView` (Liquid Glass on iOS 26, minimising on scroll), tinted with the
  selected tab's energy colour, with the custom glyphs.
- **Tab glyphs** are custom, one source in `design/` generated for both platforms (an outline and
  a filled form on a 24 grid, 2 pt rounded strokes): Today a rising sun arc, Train a double chevron
  striding forward, Fuel a flame, Shop a basket, Coach a four-point spark. The same double chevron
  is the app mark.
- Every other icon comes from the platform set (SF Symbols; Material Symbols Rounded), filled, in
  one mapping file per app. No default-weight outline icons.
- Top bar: glass, with a large title that collapses on scroll. On screens with a full-bleed hero the
  top bar starts fully transparent and gains its glass as content scrolls under it.
- Settings open from the avatar on Today. Detail screens push; creation flows are sheets.
- **App icon and splash**: the double chevron in `onField` white over `field.dawn`. Android ships
  adaptive and themed icons; iOS ships light, dark and tinted variants.

## 8. Components

Built once per app with the same names and behaviour. Version 1's components stay; these are new
or changed:

| Component | What it is |
| --- | --- |
| `EnergyField` | The animated gradient of §1.3, with `energy`, and a static form for old devices, reduce motion and tests. iOS 18+ `MeshGradient`; Android 13+ a runtime shader; otherwise layered radial gradients. |
| `HeroNumber` | A number in `hero` or `heroSmall` with its unit and an `eyebrow`, rolling up on arrive. |
| `Statement` | The spoken headline in `statement`, at most three lines. |
| `ArcGauge` | A 270° arc, 16 dp thick with round caps, sweeping to a value, with a `HeroNumber` inside. Replaces the thin ring for readiness. |
| `ScallopBadge` | The scallop shape holding a short value or a glyph; fills on completion. |
| `EnergyTile` | A square-ish tile filled with an energy's container colour: an `eyebrow`, a big value, one line of text and one action, with room for a quiet second one (Skip beside Done). Used in threes on Today. |
| `StatTile` | A small tile with an `eyebrow` and one signed figure in the energy it belongs to: the readiness drivers. |
| `HeroTopBar`, `AvatarButton` | The top bar over a full-bleed hero, transparent until content scrolls under it, and the person's initials in a glass circle. |
| `LoadSkyline` | The week as seven rounded bars of training load; today's bar in full Stride, past bars solid, future bars outlined; a rest day is a Dusk dot. Tapping a bar selects the day. |
| `PlateRing` | Macro split as a thick three-part ring ("the plate") with kilojoules as a `HeroNumber` in the middle. Replaces `MacroBar` as the main macro display; `MacroBar` remains for compact rows. |
| `RecipeCover` | Generated cover art for a recipe: one of three layouts (stacked arcs, overlapping circles, diagonal bands) chosen by a hash of the recipe id, coloured from the aisle colours of its three heaviest ingredients. Same recipe, same art, on both platforms and in both schemes: a cover is artwork, so it always uses the bright (dark-scheme) aisle colours, never the darker light-scheme ones. Never a stock photo or a grey box. |
| `ReceiptList`, `ReceiptRow`, `TillTotal` | The shopping list as a till receipt: a paper-toned card with a perforated top and bottom edge, aisle tabs in aisle colours, item names left, quantities and prices right in tabular figures, a dotted leader between; `TillTotal` is the running total in `heroSmall` that counts when it changes. |
| `Ticket` | A proposal from the coach or a generator: a card with a perforated tear line, a summary above it and the actions below. Accept is the only filled button on it, in Dusk. A ticket that only opens the proposal (Today, Train) has one tonal button, "Review"; the button that turns the proposal down is tonal too and says what it does ("Reject"). |
| `Bubble` | Chat bubbles: the person's on their energy field colour with `onField` text, the coach's on `surfaceContainerHigh`. A streaming reply shows a soft shimmer along its last line. |
| `RollingNumber` | A number whose digits roll to a new value. |
| `WeekStrip` (changed) | The selected day sits on a scallop in the screen's energy colour; days with something planned carry a dot in that thing's energy. |
| `TrendChart` (changed) | 4 dp strokes, a gradient fill fading to the surface, the latest point as a glowing dot, the y-range as two `eyebrow` labels. |
| `ZoneBar` (changed) | 20 dp high, the cool-to-hot zone colours, gaps of 3 dp, empty zones drawing nothing. |
| `EmptyState`, `ErrorState` (changed) | A `Statement`, one large shape in the screen's energy (scallop, arc or chevron), one action. No small grey icons. |

Every component takes no colour props other than a role or an energy name, has an accessibility
role and label, supports both schemes and 200% text, honours reduce motion and reduce transparency,
and has a rendered test in the gallery (§11).

## 9. Screens

Each screen below lists its energy, its one obvious thing, and its layout from top to bottom. The
shared "Screen specifications" in `docs/PLAN.md` still decide what data and states each screen has;
this section decides how it looks.

**Reference mock-up.** `docs/design/reference/` holds a mock-up of the five tabs in dark mode:
`today.png`, `train.png`, `fuel.png`, `shop.png`, `coach.png`, and their source `mockup.html` (plain HTML
and CSS with every size, radius, colour and gradient written out; it expects Roboto Flex beside it and
falls back to a system font). It is the target for how bold the screens should be: the proportions of
the heroes, the size of the numbers, the tiles, the receipt, the tickets and the floating tab bar. Where
it and this document disagree on a detail, this document wins; where a platform control does it better,
the platform wins. Its data is invented.

### 9.1 Today (a cover, not a list)

- Energy: follows the day. Training day `field.stride`; hard day `field.fuel`; rest day
  `field.dusk`.
- Obvious thing: the readiness number.
- Hero, full-bleed, about 55% of the first screen: the field; the date as an `eyebrow`; an
  `ArcGauge` with readiness as `hero`; under it a `Statement` chosen from the day type and
  readiness; the avatar in a glass circle top-trailing.
  The gauge sits at the leading edge with up to two side stats beside it, trailing-aligned (an
  `eyebrow` over a value: sleep, HRV), as in `docs/design/reference/today.png`; they are left out
  when there is no data and at the largest text sizes. The day type comes from today's planned
  session (threshold, intervals, race and long sessions are hard); with no session, from the fuel
  day type.
- Below the hero, overlapping its bottom edge by 24: three `EnergyTile`s in a row that scrolls
  sideways if needed: **Train** (Stride: today's session, its duration as the big value, Done),
  **Fuel** (Fuel: kilojoule target as the big value, next meal, Open), **Shop** (Fuel container on
  paper: items left as the big value, estimated total, Open).
- Then the readiness breakdown as four small tiles (HRV, resting heart rate, sleep, load), each a
  signed number in the energy it belongs to, and a waiting proposal as a `Ticket` if there is one.
- "Last synced" is an `eyebrow` at the very bottom.
- **After a workout** the refuel card is the obvious thing, until its window passes or "I've eaten"
  is pressed. The hero shrinks to the date, one row of stats (readiness joins sleep and HRV, no
  gauge) and the `Statement`, always on `field.stride`: effort done. The card overlaps the hero's
  bottom edge by 24 where the tiles did, full width, in the Fuel container with the hero card's
  corners: "Eat by 6:40 pm" as an `eyebrow`, carbs as `heroSmall`, protein and fluid as
  `headlineSmall` beside it (below it when there is no room), the planned meal that covers it as
  `titleMedium`, then the reason. Actions: "I've eaten" filled, and "See meals", or "Ask the coach"
  when no planned meal covers it. After a light session a headline, "Your next meal covers it",
  replaces the numbers. The three tiles follow below.
- **After a week ends** a card under the readiness tiles gives last week's headline from the weekly
  review, with "See your week" as a tonal button, until the review is opened. It never replaces the
  day's obvious thing. Then the review lives in Train (§9.7).
- The `Statement`, first match wins, the same on both apps: refuel card with amounts "Done.
  Refuel."; refuel card after a light session "Done. Eat as usual."; training done "Done. Recover
  well."; then by the day. Training is done when any workout finished today, planned or not, or a
  session is marked done, and no session is still to come.

### 9.2 Train

- Energy: Stride. Obvious thing: this week's `LoadSkyline`.
- Top: a short hero on `field.stride` with the week's title as a `Statement` ("Week 3. Build.")
  and the `LoadSkyline` standing on its bottom edge.
- The selected day's workout as a hero card: an intensity edge (a 6 dp bar in the zone colour of
  its target), the name, the duration as `heroSmall`, the purpose in one line, Done and Skip.
- Proposals: `Ticket`s that open a sheet of swipeable week cards, each showing before and after.
- "Your week", a row above the trends, opens the weekly review (§9.7) at any time.
- Trends: `TrendChart` cards. History: rows with a sport glyph on a Stride scallop, distance or
  duration as the bold part, source as an `eyebrow`.
- Workout detail: hero with the main number (`hero`: distance or duration), then `ZoneBar`, splits
  and charts.

### 9.3 Fuel

- Energy: Fuel. Obvious thing: the `PlateRing`.
- Top: `WeekStrip`, then a hero on `field.fuel` with the day-type `Statement` ("Hard day. Eat for
  it.") and the `PlateRing` with the kilojoule target inside.
- Meals: cards with a `RecipeCover` filling the leading third (or the top on narrow widths), the
  meal as an `eyebrow`, the recipe name in `headlineSmall`, kilojoules as the bold figure, Swap as
  a tonal chip.
- Recipe screen: the `RecipeCover` as a full-bleed hero that the title sits on, then ingredients
  as a `ReceiptList`, then steps as large numbered statements.
- "Add week to grocery list" is the single floating action on glass.

### 9.4 Shop

- Energy: Fuel on paper. Obvious thing: the `TillTotal`.
- The total is what is still to buy: it counts only unticked items, so it rolls down as items go in
  the trolley and reads $0.00 when everything is ticked. Quantities read as a person would say
  them: 1.2 kg, not 1200 g; 1 L, not 1000 ml.
- Top: retailer picker as chips, then the `TillTotal` under one short sentence-case line in a small
  body style that says where the estimate came from ("Estimate from your prices and national
  averages, 12/12/2026"). It is not an `eyebrow`: an eyebrow is a few words.
- The list is one `ReceiptList` with aisle tabs. Ticking follows §6. Ticked items collect under a
  "In the trolley" tab at the end.
- Pantry, Price book and Scan receipt are a glass action cluster above the tab bar.
- Receipt review shows the scanned receipt as a `ReceiptList` beside what was understood.

### 9.5 Coach

- Energy: Dusk. Obvious thing: the conversation, and when there is one, the `Ticket`.
- The large statement header belongs to the empty state. Once the thread has messages it gives
  way to the conversation. The guidance note by the input bar is sentence case in a small body
  style, two lines at most ("General guidance, not medical advice. Talk to a health professional
  about injury or illness."), never a block of capitals.
- `Bubble`s as in §8; proposals as `Ticket`s in the thread; the input bar on glass above the tab
  bar with the disclaimer as an `eyebrow` line, not a card.
- Empty thread: a `Statement` ("Ask me about your week.") over `field.dusk`, with three suggestion
  chips.

### 9.6 Onboarding, Settings and states

- Welcome's statement is "Train. Eat. Shop." on `field.dawn`, which is Stride with a Fuel glow in
  one corner, never a blend that passes through olive or brown. Settings rows lead with a
  `ScallopBadge` icon in the energy the row belongs to.

- Onboarding: one full-bleed page per step, Welcome and sign in on `field.dawn` and each later step
  on its energy's field (a part-way blend from dawn turns muddy), a
  `Statement` as the question, the control large and central, a progress line of scallops.
- Settings: grouped lists on paper or ink; Appearance shows live swatches of each seed as scallops
  and a small preview of Today.
- Loading: skeletons in the shape of the real content, including the hero. Empty and error states
  as in §8. Offline: a glass toast, never a banner that pushes content.

### 9.7 Weekly review

- Energy: the headline finding's (training Stride, recovery Dusk, food Fuel). Obvious thing: the
  headline finding.
- Hero: "Week of 14/12/2026" as an `eyebrow`, the finding's figure as `hero` with its unit beside
  it, the finding as a `Statement`, one sentence. A finding with no figure leaves the number out.
- Then up to three findings, each a card with its figure as `displayMedium` in its own energy.
- Then "Next": the one suggestion, solid in Fuel (plan meals) or Dusk (ask the coach) with the hero
  card's corners and the screen's only filled button. An earlier week has none.
- Then small tiles, two to a row, for the numbers no finding gave; a zero is left out, never shown.
  The groceries tile says "estimate" or "receipts", since many foods have no price.
  `TrendChart`s of training load by week and readiness by day follow, with three points or more.
- "Week before" and "Week after" are tonal buttons at the end.
- A quiet week is one kind sentence and the suggestion. No empty tiles, no missed count, no streak.

## 10. Accessibility (unchanged, and it outranks everything above)

- Contrast is at least 4.5:1 for text and 3:1 for meaningful graphics on every role pair in use, in
  both schemes, checked by a unit test over the generated schemes, the data colours and the fields.
  On an energy field, `hero`, `heroSmall` and `statement` count as large text (3:1); see §1.3.
- Everything is reachable and labelled for VoiceOver and TalkBack. Charts, gauges, the skyline, the
  plate and recipe covers expose a text summary (a cover is decorative and hidden).
- Nothing depends on colour, motion or transparency alone. Reduce motion and reduce transparency
  are honoured as described. Text scales to 200%.
- Touch targets are at least 48 dp / 44 pt, including every tab in the pill.

## 11. Gallery and design review

- Each app has a **gallery**: every component in every state, light and dark, plus 200% text for
  the type-heavy ones. Android renders it with Roborazzi into `android/design/src/test/screenshots`.
  iOS renders it and every screen to PNG in the app's tests (`ImageRenderer`), and the iOS workflow
  uploads them as the `ios-screens` artifact; iOS images are for review, not compared in CI.
- Every screen has rendered images in light, dark and 200% text, for content and for its loading,
  empty, error and offline states.
- **Design review.** A design task is not finished when its checks pass. When its images are
  rendered, its agent lists them and asks for a design review in its chat, then waits. The review
  looks at the images against the tests at the top of this document and answers with changes or
  with "approved". Only then does the agent say ready.

## 12. Voice

Plain, specific, calm in the body; short and confident in statements. Metric units, kilojoules by
default, dates as `dd/mm/yyyy`, NZ English spelling. The coach explains why, not just what. No
streak guilt, no body shaming, no medical claims.
