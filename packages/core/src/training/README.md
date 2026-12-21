# Training analytics engine

Pure, deterministic functions for `packages/core/src/training`. No I/O; every
function documents its formula and source in its module JSDoc.

| Module         | Exports                                                                                 | Purpose                                                                                             |
| -------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `dates.ts`     | `localDateInTimeZone`, `daysBetween`, `addDays`, `weekdayMondayZero`, `eachLocalDate`   | Local calendar days in the user's time zone (Monday = 0).                                           |
| `zones.ts`     | `heartRateZones`, `hrZoneFor`, `timeInZones`, `totalZoneSeconds`, `zonePercentages`     | Karvonen heart-rate zones from max and resting heart rate.                                          |
| `load.ts`      | `sessionLoad`, `trimp`, `powerLoad`, `rpeLoad`                                          | Session load: provided load, Banister TRIMP, power TSS with FTP, RPE × duration.                    |
| `analytics.ts` | `dailyLoadSeries`, `loadMetricsSeries`, `exponentiallyWeightedLoad`, `trailingWeekLoad` | Dense daily load, acute (7-day) and chronic (42-day) EWMA, form, ACWR, ramp flag.                   |
| `dedupe.ts`    | `dedupeWorkouts`, `areDuplicateWorkouts`, `sportFamily`, `SOURCE_PRIORITY`              | Cross-source workout merge and field priority from `docs/ARCHITECTURE.md` §3.2.                     |
| `summaries.ts` | `buildDailySummaries`                                                                   | Daily summaries from workouts, samples and sleep per local day, with readiness.                     |
| `readiness.ts` | `readiness`                                                                             | 0–100 score from HRV, resting HR, sleep and recent load; `insufficient_data` under 7 days.          |
| `plan.ts`      | `validateTrainingPlan`                                                                  | Typed plan violations: load ramp, rest days, availability, hard sessions back to back, event taper. |

## Formulas and sources

- **Heart-rate zones**: Karvonen, Kentala & Mustala (1957), heart-rate reserve
  percentages at 50/60/70/80/90/100%.
- **TRIMP**: Banister (1991), sex-specific exponential constants, male constants
  for unspecified sex.
- **Power load**: TSS shape from Coggan, Allen & McGregor, _Training and Racing
  with a Power Meter_: `(durationS / 3600) * (power / ftpW)^2 * 100`.
- **RPE load**: Foster et al. (2001) session-RPE, CR10 RPE × minutes.
- **Acute/chronic load**: Banister impulse-response time constants of 7 and 42
  days, `alpha = 1 - exp(-1 / N)`.
- **ACWR flag**: Gabbett (2016) upper bound of the 1.3 "sweet spot".
- **Readiness**: weighted drivers (HRV 36, resting HR 24, sleep 24, load 16)
  against 28-day baselines and last night's sleep need (default 8 hours).
- **Plan validation**: weekly ramp ≤ 10% (15% below a low base of 100 load
  units), one rest day per week, availability with Monday = 0, hard sessions
  (tempo, threshold, vo2) not on adjacent days, event week load ≤ 80% of the
  preceding peak.

## Choices where the contract was silent

- Provided `Workout.load` wins over computed methods.
- `manual` source sits between health stores and Strava in dedupe priority.
- Sleep is attributed to the local day it ends; samples to the local day they
  start. Steps and active energy sum; HRV, resting HR and weight average (weight
  takes the latest reading of the day); sleep uses light + deep + REM when
  stages exist.
- Readiness counts a day with data when it has HRV, resting HR, sleep or load
  above zero; fewer than 7 such days up to the scored date returns
  `insufficient_data`.
- Plan weeks are evaluated in array order; availability `minutesPerDay` uses
  Monday = 0. A taper is required when an event goal's `targetDate` falls within
  the plan.
