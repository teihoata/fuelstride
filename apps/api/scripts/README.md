# Stats NZ food price averages import

Fuelstride never scrapes supermarket prices. When a national fallback estimate is useful, the
operator imports Stats NZ's published national average food prices into
`national_average_prices`; the app shows these estimates labelled as `national_average`, with the
month they were published and their age.

## Where to get the CSV

1. Open the Stats NZ Food Price Index **Selected Monthly Weighted Average Prices** table on
   Figure.NZ: https://figure.nz/table/BbCZ4OW1Nk3LzCX5 (Stats NZ Infoshare also publishes it at
   https://infoshare.stats.govt.nz/).
2. Download the full table as CSV (monthly, with the columns below). The repository does not commit
   the dataset; the files in `test/fixtures/` are invented samples for tests.

The Figure.NZ CSV has these columns (and a few extra metadata columns that are ignored):

`Month, Item, Item Code, Quantity, Measure, Value, Value Unit, Value Label, Null Reason, Metadata 1`

Stats NZ publishes these as national averages per standard unit pricing basis, not as shop prices.
The importer stores each item's newest month with a value as a price per **kg** (mass), per **litre**
(volume) or **each** (count), plus that month as `observedAt`.

**Attribution:** This work is based on/includes Stats NZ's data which is licensed by Stats NZ for
reuse under the Creative Commons Attribution 4.0 International licence. See
`docs/ATTRIBUTIONS.md`.

## Run the import in the live container

The production image has compiled JavaScript (`apps/api/dist`) and node, with no TypeScript tools,
so run the compiled CLI directly inside the API container. Passing `-` reads the CSV from stdin, so
there is no need to copy the file into the container:

```sh
docker compose exec -T api node apps/api/dist/cli/import-stats-nz-prices.js - \
  < /path/to/figure-nz-weighted-average-prices.csv
```

On the NAS deployment the API container is named `fuelstride-api`; there the equivalent command is:

```sh
docker exec -i fuelstride-api node apps/api/dist/cli/import-stats-nz-prices.js - \
  < /path/to/figure-nz-weighted-average-prices.csv
```

The command migrates first, upserts every imported item by `(name, unit_price_basis)` so running it
again is safe and leaves no duplicates, and prints the count plus every skipped row. Add
`--dry-run` to parse and report what would be imported without connecting to the database or
changing anything:

```sh
docker compose exec -T api node apps/api/dist/cli/import-stats-nz-prices.js --dry-run - \
  < /path/to/figure-nz-weighted-average-prices.csv
```

## Run from the source tree (development)

Build once (`npm run build`), then:

```sh
DATABASE_URL=postgres://user:pass@localhost:5432/fuelstride \
  npm run prices:import --workspace=@fuelstride/api -- /path/to/figure-nz-weighted-average-prices.csv
```

Add `--dry-run` after the file path, or pass `-` to read stdin.

## What is imported and what is skipped

- For each item, the importer uses the **newest month that has a value**. Blank values (for example
  the newest month's `not available` row) are ignored; if a newer month is blank, the older month
  with a value is used. When an item has several rows in that month (different pack sizes), the
  larger pack size sets the unit price and the others are reported as skipped.
- `Quantity` is turned into grams, millilitres or a count, then into a unit price:
  `1kg`, `375g`, `2 litres`, `1.5 litres`, `1 dozen` (12 each), `6 pack` (6 each), `1`
  (1 each), `5 pieces` (5 each), `1 pack of six 150 grams pottles` (900 g),
  `250ml, 6 pack` (1500 ml) and `a box of 100` (100 each) are supported. Prices are stored per kg,
  per litre or each.
- Ranges (`1 to 1.5 litre`, `6 or 8 pack`, `10-15g`, `100g to 250g`), multipacks with no size
  (`Multipack of 5`, `Multipack of 3 to 5`), chicken size numbers (`No. 15`) and unknown strings
  are skipped and printed with a reason. Takeaway and restaurant items (any measure containing
  `takeaway`, and items such as burgers, fish and chips, hot pies, sandwiches and café drinks) are
  skipped and printed too.

## Does it match the recipe catalogue?

National averages match ingredient names by the same normalised name (ignoring case, plurals, sizes
and packaging words) or through the small explicit alias table in
`packages/core/src/grocery/matching.ts`. Loose subset matches are refused: for example, `Tomato`
never gets `Canned tomato sauce` or `Tomato based pasta sauces`, `Apple` never gets
`Apple based fruit juice`, `Water` never gets `Soft drink`, `Butter` never gets `Peanut butter` and
`Cream cheese` never gets `Cream`. Items listed by number (such as apples or cucumber) use the
recipe ingredient's `grams` to price them by weight.

To see every ingredient in the shipped recipes and the average it gets (or none), with a sample
estimate from its first use:

```sh
npm run build
npm run prices:report --workspace=@fuelstride/api -- /path/to/figure-nz-weighted-average-prices.csv
```

## Accepted CSV shapes

- **Figure.NZ / Stats NZ table:** the `Month, Item, Quantity, Measure, Value` format above.
- **Infoshare long CSV:** columns `Period` (or `Date`), `Series Title` (or the item name), `Units`
  and `Data Value` in NZ dollars. A series title such as `Bananas, per kg` supplies the item name
  and basis; a `Units` value such as `Dollars per kilogram` supplies the basis.
- **Normalised CSV:** `name`, `unit_price_cents` (whole cents, or a dollar `value` column),
  `unit_price_basis` (`kg`, `100g`, `l`, `100ml`, `each`) and optional `observed_at`.
