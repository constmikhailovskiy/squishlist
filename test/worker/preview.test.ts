import { describe, expect, it } from "vitest";
import { isPublicHttpsUrl, parseMeta } from "../../worker/preview";
import { call, makeList, OWNER, setup } from "./helpers";
import { fakeFetch } from "./fakes";

const PAGE = "https://shop.example/p/lamp";

describe("parseMeta", () => {
  it("reads og tags in either attribute order and decodes entities", () => {
    const html = `<head><meta content="Лампа &amp; абажур" property="og:title"><meta property="og:image" content="https://cdn.example/l.jpg"></head>`;
    expect(parseMeta(html, PAGE)).toEqual({ title: "Лампа & абажур", image: "https://cdn.example/l.jpg" });
  });

  it("resolves relative and protocol-relative pictures against the page", () => {
    expect(parseMeta(`<meta property="og:image" content="/img/a.jpg">`, PAGE).image).toBe("https://shop.example/img/a.jpg");
    expect(parseMeta(`<meta name="twitter:image" content="//cdn.x/a.jpg">`, PAGE).image).toBe("https://cdn.x/a.jpg");
  });

  it("falls back to <title> and to twitter tags, and drops http pictures", () => {
    const html = `<title>  Чайник | Shop </title><meta property="og:image" content="http://insecure.example/a.jpg"><meta name="twitter:image" content="https://cdn.example/t.jpg">`;
    expect(parseMeta(html, PAGE)).toEqual({ title: "Чайник | Shop", image: "https://cdn.example/t.jpg" });
    expect(parseMeta(`<meta property="og:image" content="http://insecure.example/a.jpg">`, PAGE)).toEqual({});
  });
});

describe("isPublicHttpsUrl", () => {
  it.each([
    ["https://shop.example/x", true],
    ["https://rozetka.com.ua/ua/lamp/p1/", true],
    ["http://shop.example/x", false],
    ["https://localhost/x", false],
    ["https://127.0.0.1/x", false],
    ["https://10.1.2.3/x", false],
    ["https://192.168.0.1/x", false],
    ["https://172.20.0.1/x", false],
    ["https://169.254.169.254/x", false],
    ["https://[::1]/x", false],
    ["https://printer.local/x", false],
    ["not a url", false],
  ])("%s → %s", (url, ok) => expect(isPublicHttpsUrl(url)).toBe(ok));
});

describe("POST /api/items/preview", () => {
  it("returns title, picture and the link", async () => {
    const ctx = setup({
      fetch: fakeFetch({ [PAGE]: () => new Response(`<meta property="og:title" content="Лампа"><meta property="og:image" content="/a.jpg"><meta property="product:price:amount" content="1299.00"><meta property="product:price:currency" content="UAH">`, { headers: { "content-type": "text/html; charset=utf-8" } }) }),
    });
    await makeList(ctx);
    const res = await call(ctx, "POST", "/api/items/preview", OWNER, { url: PAGE });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ title: "Лампа", imageUrl: "https://shop.example/a.jpg", priceUah: 1299, links: [PAGE] });
  });

  it("returns just the link when the shop can't be read, and 400 for http", async () => {
    const ctx = setup();
    await makeList(ctx);
    expect(await (await call(ctx, "POST", "/api/items/preview", OWNER, { url: PAGE })).json()).toEqual({ links: [PAGE] });
    expect((await call(ctx, "POST", "/api/items/preview", OWNER, { url: "http://shop.example" })).status).toBe(400);
    expect((await call(ctx, "POST", "/api/items/preview", OWNER, { url: "https://127.0.0.1/" })).status).toBe(400);
  });

  it("re-checks every redirect", async () => {
    const ctx = setup({ fetch: fakeFetch({ [PAGE]: () => new Response(null, { status: 302, headers: { location: "https://10.0.0.1/admin" } }) }) });
    await makeList(ctx);
    expect(await (await call(ctx, "POST", "/api/items/preview", OWNER, { url: PAGE })).json()).toEqual({ links: [PAGE] });
  });
});
