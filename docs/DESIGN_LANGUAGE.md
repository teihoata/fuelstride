# Fuelstride design language

A cross between Material 3 (Material You) and Apple's Liquid Glass. The rule that makes the two
work together:

> **Content is Material. Chrome is glass.**
> Content sits on opaque, tonal Material 3 surfaces with expressive shape. Navigation and floating
> controls sit above it on glass. Glass never sits on glass, and content is never translucent.

Both apps are fully native (SwiftUI and Jetpack Compose), so each platform still feels like
itself: iOS gets real Liquid Glass and SF Symbols, Android gets wallpaper-based dynamic colour and
Material Symbols. The platform's own controls are used wherever one exists. Tokens (colour schemes,
shape, spacing, type, motion) have one source in `design/` and are generated into Kotlin and Swift.

## 1. Colour

Colour is expressed only as Material 3 **roles**. Screens never use a raw hex value.

Roles: `primary`, `onPrimary`, `primaryContainer`, `onPrimaryContainer`, the same four for
`secondary` and `tertiary`, `error`, `onError`, `errorContainer`, `onErrorContainer`, `surface`,
`onSurface`, `onSurfaceVariant`, `surfaceContainerLowest`, `surfaceContainerLow`,
`surfaceContainer`, `surfaceContainerHigh`, `surfaceContainerHighest`, `outline`, `outlineVariant`,
`scrim`, `inverseSurface`, `inverseOnSurface`.

Where the roles come from:

| Platform | Source |
| --- | --- |
| Android 12+ | The system's dynamic colour (`dynamicLightColorScheme` / `dynamicDarkColorScheme`), so the app follows the wallpaper. |
| Android 9–11 | The generated seed scheme. |
| iOS | The generated seed scheme, exposed as a SwiftUI environment value (`\.scheme`). |

Seed schemes are generated at build time by `design/` with `@material/material-color-utilities`
(light and dark, for each seed the user can pick) and emitted as `GeneratedSchemes.kt` and
`GeneratedSchemes.swift`. Neither app computes tonal palettes at run time.

- Brand seed: **`#1F8A70`** (deep green-teal). Tertiary accent seed: **`#FF8A3D`** (ember), used for
  fuel and energy.
- Appearance settings let the user pick the seed on iOS and older Android, or turn dynamic colour
  off on Android 12+. That is the "You" part on every platform.
- Light and dark schemes both ship and follow the system setting.
- Semantic data colours (heart-rate zones 1–5, sleep stages, macro split) are fixed tonal sets
  defined in `tokens/data.ts`, tested for contrast on `surfaceContainer` in both schemes, and always
  paired with a label or pattern so colour is never the only signal.

## 2. Materials and elevation

| Layer | What goes there | iOS 26+ | iOS 17–18 | Android 12+ | Android 9–11 |
| --- | --- | --- | --- | --- | --- |
| Base | Screen background | `surface` | `surface` | `surface` | `surface` |
| Content | Cards, lists, charts, sheet content | `surfaceContainer*` | same | same | same |
| Chrome | Tab bar, top bar, floating action cluster, sheet header, toasts | Liquid Glass (`glassEffect`, `GlassEffectContainer`) | `.ultraThinMaterial` | backdrop blur (Haze) under a `surfaceContainer` tint at 72% | opaque `surfaceContainerHigh` |

- One `GlassSurface` component per app chooses the column above. Screens never call the glass or
  blur APIs directly.
- No opacity below 1 on a glass surface or its ancestors. No shadows on glass. Glass elements that
  sit together share one container so they blend and morph as a group.
- When the system "reduce transparency" setting is on, chrome is opaque `surfaceContainerHigh`.
- Elevation between content levels is expressed by tone (`surfaceContainerLow` to `Highest`), not
  by drop shadow.

## 3. Shape

Radii: `xs 8`, `sm 12`, `md 16`, `lg 28`, `full 999`. Cards and sheets use `lg`. Buttons, chips and
the floating action cluster are fully rounded. List rows inside a card are grouped: only the first
and last rows carry the card's radius. Corners are continuous (`.continuous`) on iOS.

## 4. Type

System fonts only (San Francisco on iOS, the system sans on Android), using the Material 3 scale:
`display`, `headline`, `title`, `body`, `label`, each in large, medium and small. Numbers in
metrics use tabular figures. Text scales with the system setting up to 200% without clipping:
layouts wrap or stack rather than truncate.

## 5. Spacing and layout

A 4-point grid: `4, 8, 12, 16, 24, 32, 48`. Screen gutters are 16. Cards have 16 padding and 12
between them. Touch targets are at least 48×48 dp (44×44 pt on iOS). Android is edge to edge;
content respects safe areas and scrolls under the glass chrome with matching insets.

## 6. Motion and feedback

- Springs, not durations (SwiftUI `.spring`, Compose `spring()`), from three shared tokens:
  `spatial.fast`, `spatial.default`, `effects.default`.
- Motion explains a change (a card expanding into a detail screen, a list item checking off). It
  never decorates.
- With "reduce motion" on, movement is replaced by a short cross-fade.
- Haptics (`sensoryFeedback` on iOS, `HapticFeedback` on Android): `selection` on toggles and pickers, `success` on completing a
  workout or ticking the last grocery item, `warning` on destructive confirms. Never on scroll.

## 7. Navigation

- Five tabs: **Today, Train, Fuel, Shop, Coach**. iOS uses `TabView`, which iOS 26 draws in Liquid
  Glass and minimises on scroll. Android uses a Material 3 `NavigationBar` on the chrome layer
  (a navigation rail on wide screens).
- Icons: SF Symbols on iOS, Material Symbols on Android. The mapping lives in one file per app.
- Native navigation stacks. iOS uses large titles that collapse; Android uses a medium top app bar.
- Settings open from the avatar in the Today header. Detail screens push; creation flows are
  sheets.

## 8. Components

Built once per app (`android/design`, `ios/Fuelstride/Design`) with the same names and behaviour,
and used everywhere:

| Group | Components |
| --- | --- |
| Primitives | `Screen`, `GlassSurface`, `Surface` (tonal level prop), `Text` (role prop), `Icon`, `Divider`, `Skeleton` |
| Actions | `Button` (filled, tonal, outlined, text), `IconButton`, `Fab`, `ActionCluster` (glass), `Chip` |
| Inputs | `TextField`, `Switch`, `Slider`, `SegmentedControl`, `DatePicker`, `Picker`, `Stepper`. These are the platform's own controls, themed with the roles. |
| Containers | `Card`, `ListGroup` and `ListRow`, `Sheet`, `Banner`, `Toast`, `EmptyState`, `ErrorState` |
| Data | `MetricTile`, `Ring` (progress), `TrendChart`, `ZoneBar`, `MacroBar`, `WeekStrip` |

Every component: takes no colour props other than a role name, has an accessibility role and label,
supports both schemes, and has a rendered test (a Roborazzi screenshot on Android, a preview and
snapshot of its accessibility tree on iOS).

## 9. Accessibility

Contrast is at least 4.5:1 for text and 3:1 for meaningful graphics on every role pair in use, in
both schemes, checked by a unit test over the generated schemes. Everything is reachable and
labelled for VoiceOver and TalkBack, charts expose a text summary, and nothing depends on colour,
motion or transparency alone.

## 10. Voice

Plain, specific, calm. Metric units, kilojoules by default, dates as `dd/mm/yyyy`, NZ English
spelling. The coach explains why, not just what. No streak guilt, no body shaming, no medical
claims.
