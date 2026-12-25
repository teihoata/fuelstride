# Nutrition engine (`@fuelstride/core/nutrition`)

Pure, deterministic functions for Fuelstride's nutrition targets, recipe
nutrition, meal-plan validation and food composition loading. No I/O, no clock
access: callers pass the date (a local `YYYY-MM-DD` string), the profile, the
goal and the day's planned or completed workouts.

## Sources

- **Mifflin-St Jeor resting energy** - Mifflin MD, St Jeor ST, Hill LA, et al.
  _A new predictive equation for resting energy expenditure in healthy
  individuals._ Am J Clin Nutr. 1990;51(2):241-247. For an unspecified sex the
  mean of the male and female constants is used. The equation is for adults
  (18+); `nutritionTargets` throws below 18.
- **Non-exercise activity** - 30% of resting energy, consistent with the
  FAO/WHO/UNU (2004) _Human Energy Requirements_ physical activity level bands
  once planned training is added.
- **Training energy** - recorded workout `energyKJ` when present; otherwise
  ACSM metabolic equation (`kcal/min = MET x 3.5 x kg / 200`), with MET values
  from the Compendium of Physical Activities (Ainsworth et al., 2011).
- **Protein** - 1.2-2.0 g/kg/day sports nutrition consensus (ACSM/AND/DC Joint
  Position Statement, _Nutrition and Athletic Performance_, 2016); 1.6-2.0 g/kg
  for strength and weight-change goals (ISSN Position Stand, _Protein and
  Exercise_, 2017). The NRV RDI for adults is 0.84 g/kg (men) and 0.75 g/kg
  (women).
- **Fat and carbohydrate** - fat is 22-30% of energy, within the NRV
  acceptable macronutrient distribution range (20-35%); carbohydrate fills the
  remaining energy, so it is periodised upward on hard and long days.
- **Fibre** - NRV adequate intake: 30 g/day men, 25 g/day women (19+).
- **Fluid** - NRV adequate intake: 2.6 L/day men, 2.1 L/day women, plus 500 ml
  per hour of training (ACSM 2016 recommends 0.4-0.8 L/h during exercise).
- **Refuelling after a workout** (`refuel.ts`, D-52) - AND/DC/ACSM Joint Position Statement,
  _Nutrition and Athletic Performance_ (2016): 1-1.2 g/kg/h of carbohydrate when under 8 hours
  separate two sessions, 0.25-0.3 g/kg or 15-25 g of protein within 2 hours, no gain shown above
  40 g, 0.4-0.8 L/h of fluid. ISSN Position Stand, _Nutrient Timing_ (2017): 20-40 g of protein a
  serving. The amounts by effort, the floors and caps, and the light-session limits are
  Fuelstride's own choices inside those ranges.
- **Sustainable weight change** - deficits and surpluses are limited to a safe
  weekly rate: at most 1% of body weight per week (capped at 1 kg/week) for
  loss, and 0.5 kg/week for gain (ACSM 2016; ISSN _Diets and Body Composition_,
  2017). Energy in one kilogram of fat mass is taken as 7700 kcal
  (32.2 MJ/day). Every target (maintenance, deficit or surplus) is held at or
  above the energy floor: the greater of resting energy and a conservative
  absolute floor (5.0 MJ women, 6.3 MJ men, average when sex is unspecified).
- **Nutrient Reference Values for Australia and New Zealand** - NHMRC and the
  New Zealand Ministry of Health (2006, updated 2017),
  https://www.eatforhealth.gov.au/node/20.

## Day types

From planned or completed workouts, in order:

1. `rest` - no sessions (skipped and moved planned sessions do not count).
2. `long` - any session of 90 minutes or more.
3. `hard` - any session at tempo, threshold, VO2, strength, HIIT, or RPE 7+.
4. `easy` - any other session.

## Meal-plan validation

`validateMealPlan(plan, targets, prefs, recipes)` returns typed violations:

- daily energy within 10% of target and not below the absolute energy floor;
- daily protein within 90-125% of target;
- declared allergens, detected from ingredient names and from recipe tags
  (`contains:<allergen>` or the allergen name as a tag);
- dislikes, matched as whole words or simple plurals;
- dietary pattern (`omnivore`, `vegetarian`, `vegan`, `pescatarian`) checked
  from ingredient names and `contains:<food>` tags;
- weeknight (Monday-Friday) dinners no longer than `maxWeeknightMinutes`;
- no dinner recipe repeated in the same calendar week.

Allergen and dietary-pattern detection is a deterministic keyword check over
ingredient names plus explicit tags. It is deliberately conservative: recipes
should carry explicit `contains:<allergen>` tags when a product name does not
contain the allergen keyword.

## New Zealand FOODfiles licence and attribution

The food composition data used with this module is the **New Zealand
FOODfiles**(TM) database, owned by The New Zealand Institute for Bioeconomy
Science Limited (trading as The Bioeconomy Science Institute) and the Ministry
of Health (New Zealand) on behalf of the Crown. The data file is **not**
committed to this repository; `loadFoodfiles` reads the tilde-delimited
`Standard DATA.AP` file supplied by the operator.

The FOODfiles Terms of Use (https://www.foodcomposition.co.nz/terms) grant a
worldwide, non-exclusive, non-transferable, royalty-free right to use the data
subject to these conditions:

- **Do not modify any part of the FOODfiles Data.** The loader reads values
  without altering the source file. Derived recipe and meal-plan totals are
  Fuelstride's calculations and must not be presented as FOODfiles values.
- **Keep the data in its original and unaltered form** when presenting it.
- **Attribute the source** on or within the product. Required attribution text:

  > Food composition data: New Zealand FOODfiles(TM) 2024, The New Zealand
  > Institute for Bioeconomy Science Limited and the Ministry of Health (New
  > Zealand). Used unaltered.

- **Tell third parties** who receive access to works using the data that the
  FOODfiles Terms of Use apply, and provide access to the works to the data
  owners on request.
- Notify the data owners immediately if the security or integrity of the data
  may be threatened or compromised.

The current dataset is New Zealand FOODfiles(TM) 2024 Version 01 (2,857 foods,
87 standard components); the loader selects the FSANZ total metabolisable
energy (kJ), total protein, total fat, FSANZ available carbohydrate and total
dietary fibre columns. Blank cells are treated as zero and `<x` values as half
the reporting limit. Missing or unmatched nutrient columns cause the loader to
throw rather than silently guess.
