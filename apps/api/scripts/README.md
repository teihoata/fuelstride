# Stats NZ food price averages import

Fuelstride never scrapes supermarket prices. When a national fallback estimate is useful, the
operator imports Stats NZ's published national average food prices into
`national_average_prices`; the app labels these estimates as `national_average`.

## Where to get the CSV

1. Open Stats NZ Infoshare: https://infoshare.stats.govt.nz/
2. Choose the **Food Price Index: Selected Monthly Weighted Average Prices** table (also
   mirrored on Figure.NZ at https://figure.nz/table/BbCZ4OW1Nk3LzCX5).
3. Select the latest month and export as CSV.

Stats NZ publishes these as national averages per standard unit pricing basis (per kg, per 100 g,
per litre, per 100 mL or each), not as shop prices. The repository does not commit the dataset;
`test/fixtures/stats-nz-prices.sample.csv` is a small invented sample for tests.

## Run the import

```sh
DATABASE_URL=postgres://user:pass@localhost:5432/fuelstride \
  npm run prices:import --workspace=@fuelstride/api -- /path/to/food-prices.csv
```

The script runs the committed migrations and upserts each row by item name and unit price basis.

## Accepted CSV shapes

- **Infoshare long CSV:** columns `Period` (or `Date`), `Series Title` (or the item name), `Units`
  and `Data Value` in NZ dollars. A series title such as `Bananas, per kg` supplies the item name
  and basis; a `Units` value such as `Dollars per kilogram` supplies the basis.
- **Normalised CSV:** `name`, `unit_price_cents` (whole cents, or a dollar `value` column),
  `unit_price_basis` (`kg`, `100g`, `l`, `100ml`, `each`) and optional `observed_at`.
