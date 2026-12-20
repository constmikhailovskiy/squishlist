# UAH price on items: design

Date: 2026-12-20. Status: approved.

## Intent

When the owner pastes a product link, the site also reads the price and shows it in hryvnias on the item's hang tag. This reverses the original non-goal "prices, currencies" on purpose, in the narrowest form that helps: UAH only.

## Approaches

- **A. UAH only, others ignored; owner can type or fix it** (chosen). Simplest, and it never shows a wrong number.
- B. Convert other currencies with the National Bank of Ukraine daily rate. Rejected for now: a second outside service and a number that is only approximately right.
- C. Show the shop's own currency. Rejected: the audience thinks in hryvnias.

## Design

- **Reading.** `parsePrice(html)` in `worker/preview.ts` looks, in order, at:
  1. Open Graph: `product:price:amount` + `product:price:currency` (also `og:price:*`).
  2. JSON-LD `Product` → `offers` (object, array, `AggregateOffer.lowPrice`, nested in `@graph`): `price` + `priceCurrency`. Several offers: the lowest UAH one.
  3. Microdata: `itemprop="price"` and `itemprop="priceCurrency"` `content` attributes.

  Only currency `UAH` counts; anything else or a missing currency gives no price.
- **Numbers.** "1 299,00", "1299.00", "1 299" and "1,299.00" all read as 1299. Kept as whole hryvnias, rounded. Valid range 1–10 000 000.
- **Storage.** `items.price_uah INTEGER` (nullable), migration `0002_price.sql`.
- **API.** Preview returns `priceUah?`. `CreateItem` and `PatchItem` accept `priceUah: number | null` (null clears). `Item` gains `priceUah: number | null`.
- **UI.** A price field in the add form (pre-filled, editable) and in the edit form. The hang tag shows `1 299 ₴` (Ukrainian digit grouping) in mono, under the note, for owner and visitors.
- **No refresh.** Read once when the item is added.

## Not in scope

Currency conversion, price history, refreshing prices, sorting by price.
