**Biggest finding:** Woolworths NZ's website, app and Everyday Rewards have been offline since 08/12/2026, after a cyber incident at the Woolworths Group. Nothing from Woolworths online can be checked or used right now. The Foodstuffs sites (PAK'nSAVE and New World) are up but sit behind Cloudflare. No NZ supermarket offers official data access.

**Key:** **[LIVE]** = I checked it today (21/12/2026) with curl or a page fetch. **[READ]** = from a search result, article or someone else's code, not checked live.

## 1. Official data access
- **No official API, affiliate feed or data licence from any NZ supermarket** [READ]. Grocer.nz scrapes public pages. Its developer said supermarkets "support" the app but asked them to "provide a public interface", so none existed then (RNZ, 18/12/2023): https://www.rnz.co.nz/news/national/505015/supermarkets-support-grocery-price-comparison-app-developer
- **The law doesn't force price-data access** [READ]:
  - The 2022 market study's recommendation 12 was that the big retailers "cooperate with price comparison services". The government agreed, but nothing in the Grocery Industry Competition Act 2023 requires a data feed: https://mbie.govt.nz/dmsdocument/25654-response-to-the-commerce-commissions-retail-grocery-sector-market-study-summary
  - I found no 2025–26 open-data or Consumer Data Right designation for groceries. The Annual Grocery Report 2025 (02/06/2026) is about monitoring only.
- **Stats NZ** [READ]: the Food Price Index "Selected Monthly Weighted Average Prices" are national averages per item, not prices by store or product. They're published through Infoshare and Figure.NZ, reportedly under CC BY 4.0. Fine for sanity checks or a fallback estimate, not for shop prices: https://figure.nz/table/BbCZ4OW1Nk3LzCX5

## 2. Unofficial endpoints and open-source projects
- **Woolworths** (from maxazure's code [READ]; robots.txt and the Akamai headers [LIVE]):
  - Guest flow: `GET /` for a session, then `GET /api/v1/addresses/pickup-addresses`, then `PUT /api/v1/fulfilment/my/pickup-addresses {"addressId":…}` to pick a store.
  - Products: `GET /api/v1/products?target=search&search=…` or `target=browse&dasFilter=Department;;…`.
  - Required header: `x-requested-with: OnlineShopping.WebApp`.
  - Akamai Bot Manager is in front (I saw the `bm_sz` cookie). The scraper gets past it by faking Chrome's TLS fingerprint (`curl_cffi impersonate="chrome"`).
  - Today the API returned a **503 holding page: "Our website and app are temporarily unavailable"** [LIVE].
  - Product fields (from memory of community code, not checked): `sku`, `name`, `brand`, `barcode`, `size.volumeSize`, `size.cupPrice/cupMeasure` (unit price), `price.originalPrice/salePrice/savePrice/isClubPrice/isSpecial`, `images.big`, `departments`.
  - Outage news: https://itwire.com/business-it-news/security/woolworths-switches-off-online-shopping-in-australia-and-new-zealand-as-its-cyber-crisis-spreads
- **Foodstuffs (PAK'nSAVE / New World)** [READ]:
  - Guest token: `POST www.{brand}.co.nz/api/user/get-current-user` returns a short-lived token, sent as a Bearer header.
  - Store list: `GET api-prod.{brand}.co.nz/v1/edge/store`.
  - Search: `POST …/v1/edge/search/paginated/products` (Algolia underneath; filters such as `category0NI`).
  - Price: `singlePrice.price` is in cents. The `promotions[]` array carries Clubcard deals and multi-buys. The ID is `productId`.
  - Older site routes (`/CommonApi/Store/GetStoreList`, `ChangeStore`) are listed in this gist: https://gist.github.com/Arefu/b12d83a5dffb6573a1b1907044ad8de4
  - **Cloudflare** [LIVE]: `api-prod.paknsave.co.nz/v1/edge/store` returned 401 JSON without a token. `/shop/search` on both sites returned 403 to curl. Cloudflare Turnstile challenges are reported [READ]; the scrapers load the site in a real browser (Playwright) first.
- **Open-source projects** (checked through the GitHub API [LIVE]; none is popular):

| Repo | Stars | Licence | Last push | What it covers |
|---|---|---|---|---|
| github.com/Jason-nzd/countdown-scraper | 17 | none stated | 07/12/2026 | Woolworths, Playwright, keeps price history |
| github.com/stayradiated/clickandcollect.nz | 14 | MIT | 2023 | click & collect slots |
| github.com/OverHash/supermarket-tracker | 10 | MIT | 21/10/2026 | Rust, Woolworths only |
| github.com/maxazure/nz-supermarket-scraper | 0 | MIT | 11/10/2026 | all 3 chains; best-documented endpoints |
| github.com/Jason-nzd/warehouse-scraper | 4 | none stated | 05/09/2026 | The Warehouse |

  - Commercial scrapers also exist, e.g. Apify's New World actor (50 results a page, 1,000 per search per store).

## 3. Terms of use, robots.txt and legal history
- **PAK'nSAVE website terms** [LIVE fetch]:
  - No explicit clause on scraping or robots.
  - §5.0 forbids "copying, modifying or reposting content… unless you have express permission from us".
  - §7.0: "You must not disrupt or interfere with the Online Services or servers."
  - Source: https://www.paknsave.co.nz/terms-and-conditions
- **Woolworths NZ terms**: I couldn't fetch them (timed out during the outage). The Woolworths Group's Australian terms ban using "any robot, spider, site search and retrieval application… to retrieve or index any portion of the Site" [READ]. Assume NZ is similar.
- **robots.txt** [LIVE]:
  - Woolworths disallows `/shop/search`, which by prefix also covers `/shop/searchproducts`. It does **not** disallow `/api/`.
  - PAK'nSAVE and New World disallow `/search`, `/shop/search` and `/*?store=`. New World also disallows `/product-promotions` and `/shop/offer`. `api-prod.*` is a separate host and wasn't checked.
- **Legal history**: I found no public lawsuit or cease-and-desist against an NZ comparison service. Grocer.nz's founder mentioned "possible legal issue" risk in 2022. Foodstuffs removed its own sort-by-price option in October 2024: https://www.rnz.co.nz/news/business/532245/new-world-pak-nsave-removing-webite-sort-by-price-option-dodgy-shoppers

## 4. Hand-off without an API
- **Search deep links**:
  - Woolworths: `https://www.woolworths.co.nz/shop/searchproducts?search=milk` [READ; site down].
  - Foodstuffs: `https://www.paknsave.co.nz/shop/search?pg=1&q=milk` and the same path on newworld.co.nz [LIVE: curl gets a 403 challenge; browsers pass].
  - FreshChoice: `https://www.freshchoice.co.nz/search/SearchForm/?Search=milk` and SuperValue: `https://www.supervalue.co.nz/search/SearchForm/?Search=milk` [LIVE 21/12/2026: both sites use a GET form to `/search/SearchForm/` with field `Search`].
  - Costco NZ: `https://www.costco.co.nz/search/?text=milk` [LIVE 21/12/2026: site search URL and 200 response].
  - The Warehouse: `https://www.thewarehouse.co.nz/search?q=milk` [READ: indexed search-result URL; curl gets a 403 Cloudflare challenge].
  - Four Square: no public product search page on foursquare.co.nz [LIVE 21/12/2026].
  - Product pages: `woolworths.co.nz/shop/productdetails?stockcode={sku}` [READ].
- **No public "add to trolley" link or shared-list import** for any chain [READ]. Adding to trolley needs the logged-in browser session.
- **Realistic options**: an in-app webview or browser extension that runs in the user's own session and adds items on their behalf, or simply a list of deep links item by item.
- **Store finders**: Foodstuffs `v1/edge/store` (needs the guest token) and Woolworths `pickup-addresses`. Otherwise keep a static list of stores you collect once.

## 5. NZ food data for meal planning
- **FOODfiles 2024 v01** [LIVE]:
  - Download as Excel, tilde-delimited text (.AP/.FT) or a Windows installer: https://www.foodcomposition.co.nz/foodfiles
  - The online search got 602 new or updated records in August 2026.
  - Terms: royalty-free, commercial use allowed, but you must attribute it, keep the data "in its original and unaltered form", and the licence is non-transferable: https://www.foodcomposition.co.nz/terms
- **Open Food Facts**:
  - Licence: database ODbL, contents DbCL, images CC-BY-SA [READ].
  - API v3 is current; v2 is deprecated [READ].
  - **Anonymous `/api/v2/search?countries_tags_en=new-zealand` now returns an "accessible to users with an Open Food Facts account" page** [LIVE], so I couldn't get the NZ product count. I didn't test barcode lookup.
  - 1,257 NZ products are tagged with Health Star Rating [READ].
- **Nutrient Reference Values (Australia and NZ)** [READ]: 2006 values, with sodium and fluoride updated in 2017. The NHMRC's rolling review expects more publications in 2026. Use these plus the Ministry of Health Eating and Activity Guidelines for nutrition targets: https://www.eatforhealth.gov.au/node/20
- **Health Star Rating**: I found no official product-level dataset. Use the OFF labels or what's printed on the pack.

## 6. Pricing quirks the planner must model
- **Unit pricing** [LIVE, ComCom page]:
  - Regulations from 31/08/2023; physical stores had to comply by 31/08/2024, online by 31/08/2025.
  - Covers stores over 1,000 m² and online sellers of bread, dairy, eggs, fruit, veg, meat, fish, rice, sugar and packaged food.
  - Unit price must be shown at least 25% the size of the marked price.
  - Units per kg/100 g and per L/100 mL [READ]. Expect a unit price on every displayed price, including promotional ones.
  - Source: https://comcom.govt.nz/regulated-industries/grocery/information-for-retailers-unit-pricing
- **Loyalty prices**:
  - Woolworths has Everyday Rewards / club prices (`isClubPrice`), currently offline.
  - New World has Clubcard "Club Deals" alongside "Super Saver" and "Everyday Low Price" (https://newworld.co.nz/promotions/3-ways-to-save).
  - PAK'nSAVE has no loyalty prices.
  - Four Square has Club+ [LIVE 21/12/2026: home page promotes scanning a Club+ card]; FreshChoice and SuperValue use Everyday Rewards [LIVE 21/12/2026: FreshChoice has an Everyday Rewards page and offline notice]; The Warehouse has Club member prices [LIVE 21/12/2026]; Costco NZ is membership-only [LIVE 21/12/2026].
  - Store two prices per item and track whether the user is a member.
- **Multi-buys**: Foodstuffs puts these in `promotions[]` with a quantity threshold; Woolworths tags them as multi-buy products [READ].
- **Weekly specials cycle**:
  - Woolworths online specials run from 7am Monday to midnight Sunday, and Boosts appear each Monday [READ, Woolworths FAQ snippet].
  - Foodstuffs mailers also run Monday to Sunday, but I couldn't confirm that, so check it before relying on it.
- **GST**: all shelf prices include 15% GST.
- **Prices vary by region and store**: Foodstuffs North Island and South Island are separate co-operatives, and each owner-operator sets prices, so prices are per store (that's why searches carry `storeId`). Woolworths also varies by store [READ].

## Recommendation
1. Build the app to work without any retailer API. Recipes and nutrition come from FOODfiles plus OFF barcode lookups, and the hand-off is a list of deep links per retailer, which is clean legally.
2. Get prices under licence where possible: ask Foodstuffs and Woolworths for partner feeds, pointing to the government's accepted recommendation 12. Meanwhile, pay a licensed aggregator such as Grocer.nz rather than scraping yourself.
3. If you do collect prices yourself, collect only on the user's device or session (an extension or webview, with their store and their login). Do no central mass scraping through Akamai or Cloudflare.
4. Model each price as its own record (store, valid from–to, normal, special, member, multi-buy, unit price), so data gaps degrade cleanly.
5. Design for outages: Woolworths has been offline since 08/12/2026, and a 2027 return was reported but not confirmed. Fall back to Stats NZ averages and show a "last updated" date.
