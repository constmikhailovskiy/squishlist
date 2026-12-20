import { describe, expect, it } from "vitest";
import { parsePrice, readUah } from "../../worker/price";

describe("readUah", () => {
  it.each([
    ["1299", 1299],
    ["1299.00", 1299],
    ["1 299,00", 1299],
    ["1 299", 1299],
    ["1,299.00", 1299],
    ["1.299,50", 1300],
    ["499.5", 500],
    [" 12 500 ", 12500],
    [1299, 1299],
  ])("%s → %s", (raw, out) => expect(readUah(raw)).toBe(out));

  it.each([["", null], ["free", null], ["0", null], ["-5", null], ["20000000", null]])("%s → nothing", (raw, out) =>
    expect(readUah(raw)).toBe(out),
  );
});

describe("parsePrice", () => {
  it("reads Open Graph product tags in UAH", () => {
    const html = `<meta property="product:price:amount" content="1 299,00"><meta property="product:price:currency" content="UAH">`;
    expect(parsePrice(html)).toBe(1299);
  });

  it("reads JSON-LD offers, taking the lowest UAH one, inside @graph too", () => {
    const html = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","name":"Лампа","offers":[{"@type":"Offer","price":"2100","priceCurrency":"UAH"},{"@type":"Offer","price":"1899.00","priceCurrency":"UAH"},{"@type":"Offer","price":"10","priceCurrency":"USD"}]}]}</script>`;
    expect(parsePrice(html)).toBe(1899);
  });

  it("reads an AggregateOffer's low price", () => {
    const html = `<script type="application/ld+json">{"@type":"Product","offers":{"@type":"AggregateOffer","lowPrice":"750","highPrice":"900","priceCurrency":"UAH"}}</script>`;
    expect(parsePrice(html)).toBe(750);
  });

  it("reads microdata price attributes", () => {
    const html = `<span itemprop="price" content="349.00">349 ₴</span><meta itemprop="priceCurrency" content="UAH">`;
    expect(parsePrice(html)).toBe(349);
  });

  it("ignores prices in other currencies and prices with no currency", () => {
    expect(parsePrice(`<meta property="product:price:amount" content="49"><meta property="product:price:currency" content="USD">`)).toBeUndefined();
    expect(parsePrice(`<meta property="product:price:amount" content="49">`)).toBeUndefined();
    expect(parsePrice(`<script type="application/ld+json">{"@type":"Product","offers":{"price":"39","priceCurrency":"EUR"}}</script>`)).toBeUndefined();
  });

  it("survives broken JSON-LD", () => {
    expect(parsePrice(`<script type="application/ld+json">{oops</script><meta property="product:price:amount" content="99"><meta property="product:price:currency" content="uah">`)).toBe(99);
  });
});
