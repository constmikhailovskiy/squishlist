# Wishlist site: design

Date: 2026-12-20. Status: answers from review folded in; awaiting final approval.

## Intent

A sibling to Reshelved (reshelved.space): an extra-minimal wishlist site. Two people use it first, the author and
their partner, maybe friends later. Each person keeps one list and sends the other a fixed link. Friends reserve
things so two people don't buy the same gift, and the list's owner never finds out what has been reserved.
Occasions (birthdays, weddings) are out of scope for now.

## Goals

- One list per person. No accounts, no folders, no list names to manage.
- Starting a list needs an invite code; visiting and reserving need only the share link.
- Ukrainian interface. Titles and descriptions are shown all lowercase, by design.
- The owner adds an item by pasting a product link. The site fills in the title and picture.
- A scrollable masonry grid. Tile size follows the image's aspect ratio and the item's "want most" flag.
- Each item has a short note and one or more outbound links.
- Visitors can reserve an item and undo their own reservation.
- The owner never receives reservation data. The API leaves it out of the owner's responses, and tests pin that.
- Optional tags. Visitors pick zero or more, and matching items move to the top.
- An AI-generated picture: automatic when the link has no picture, and on request from the owner when it does.

## Non-goals

- Accounts, email, passwords, sign-in with third parties.
- Several lists per person, list sharing between owners, comments, notifications.
- Occasions, dates, prices, currencies, purchase tracking.
- Reservation expiry.
- A light theme in v1 (Reshelved is dark only too).

## Anti-goals (it fails if this happens, even when it "works")

- The owner can see a reservation through any path the UI offers: page markup, API response, network tab, a
  different error code when trying to reserve their own item.
- A visitor can trigger image generation, or spend the free allowance.
- The site needs a second hosting provider or a paid plan to run for two people.
- The look drifts into a generic shop or a Pinterest clone.

## Constraints

- Cloudflare free tier: one Worker, D1, R2, Workers AI. Deploy by Workers Builds from GitHub, the same way as
  Reshelved. The author pushes; no tool pushes for them.
- Vite + React 18 + TypeScript strict, Hono on the Worker, zod for request validation, Vitest (+ Testing Library,
  jsdom) for tests. Same versions as Reshelved where possible.
- Test-first. Tests run offline: no network, no Cloudflare account. The Worker is tested through `app.request`
  with in-memory fakes for D1/R2/AI, or Miniflare via `@cloudflare/vitest-pool-workers` (builder's call; see below).
- Nothing is copied from the `vinyl-shelf` repo; its palette and type are a reference only.

## Approaches considered

1. **Vite + React SPA with a Hono API on one Worker** (chosen). Same toolchain as Reshelved, so one set of habits
   for both sites. React handles the stateful owner editing (add from link, generate, tags, order). Cost: a
   heavier bundle than two screens need. The privacy rule lives in the API, so the client framework doesn't
   weaken it.
2. Server-rendered HTML from Hono (`hono/jsx`) plus a small script. Leanest output, and the owner's page could
   never contain reservation markup. Rejected: owner editing gets clumsy without client state, and it is a second
   way of working beside Reshelved.
3. Static page plus Durable Objects. Rejected: a new storage model with no benefit at this size, harder to test.

Hosting: Claude artifacts were checked first and do not fit. Every visitor needs a Claude account, only invited
Contributors can write, outsiders can't save anything, and the artifact owner can always read every row the rules
let others read. The author chose the Cloudflare Worker + D1 free tier.

## Identity

- On first visit the browser creates a **device key**: 32 random bytes, base64url, kept in `localStorage`. It is a
  bearer secret and goes in `Authorization: Bearer <key>` on every API call.
- The server never stores the key, only `sha256(key)` as hex (`device_hash`).
- The same key is both "who owns a list" and "who reserved an item". The partner's browser has its own key.
- **One list per device key.** `POST /api/list` is idempotent: it returns the existing list for that key if one
  exists.
- **Invite code.** Creating a list requires `{ invite }` matching the `INVITE_CODE` Worker secret (constant-time
  compare). A wrong or missing code → 403. The landing page asks for the code once; it is never stored in the
  browser after use. Every other route works without it: a visitor with a share link can view and reserve.
- **Edit link** (recovery): the owner's list page has a "Keep this link" panel showing `/#k=<key>` with a Copy
  button. Opening it on another device stores the key there and drops the hash from the address bar. The copy is
  explicit about what it is: whoever has this link can edit the list. Using a hash fragment keeps the key out of
  server logs. If the device already holds a different key, the page asks before replacing it and says what the
  device loses (its own list and its reservations); Cancel keeps the old key. (Builder's call, from the review.)
- **Known limit, written into the README:** the owner could open their own share link in a private window (a fresh
  device key) and see reservations. Without accounts nothing stops this; the site doesn't make it easy and never
  shows it on the owner's own device.

## Data model (D1)

```sql
lists (
  id           TEXT PRIMARY KEY,      -- random, internal
  share_id     TEXT UNIQUE NOT NULL,  -- random 16 bytes base64url, in the share link /l/<share_id>
  owner_hash   TEXT UNIQUE NOT NULL,  -- sha256 of the owner's device key; UNIQUE enforces one list per person
  title        TEXT,                  -- optional, e.g. "Olena's list"; empty shows "A wishlist"
  created_at   TEXT NOT NULL,
  gen_day      TEXT,                  -- UTC date of the generation counter
  gen_count    INTEGER NOT NULL DEFAULT 0
)
items (
  id           TEXT PRIMARY KEY,
  list_id      TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  position     REAL NOT NULL,         -- owner's order; fractional so a move writes one row
  title        TEXT NOT NULL,         -- ≤ 120 chars
  note         TEXT NOT NULL DEFAULT '', -- ≤ 280 chars
  links        TEXT NOT NULL,         -- JSON array of 1–3 https URLs, first is the main one
  tags         TEXT NOT NULL DEFAULT '[]', -- JSON array, ≤ 6 tags, each ≤ 24 chars, lowercased, trimmed
  image_hint   TEXT NOT NULL DEFAULT '', -- ≤ 120 chars, English, optional: what the generated picture should show
  want_most    INTEGER NOT NULL DEFAULT 0,
  image_key    TEXT,                  -- R2 key of the shown image, or NULL
  image_kind   TEXT,                  -- 'preview' | 'generated' | NULL
  image_w      INTEGER, image_h INTEGER,
  preview_key  TEXT,                  -- kept when a generated image replaces a preview, so the owner can switch back
  created_at   TEXT NOT NULL
)
reservations (
  item_id      TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,  -- one reservation per item
  by_hash      TEXT NOT NULL,         -- sha256 of the reserver's device key
  created_at   TEXT NOT NULL
)
```

Reservations sit in their own table so no owner write to `items` can touch them, and the owner's read path never
joins it. Deleting an item deletes its reservation (cascade; `PRAGMA foreign_keys` is on in D1).

## API (Hono, all under `/api`, JSON only, writes require `content-type: application/json`)

| Method & path | Who | Does |
| --- | --- | --- |
| `POST /list` | device with the invite code | create or return my list: `{ shareId, title }` |
| `GET /list` | owner | my list and items, **no reservation fields** |
| `PATCH /list` | owner | set title |
| `POST /items/preview` | owner | `{ url }` → `{ title, imageUrl?, links }` from the page's Open Graph / Twitter tags |
| `POST /items` | owner | create item; if a preview image URL is given the Worker copies it to R2 |
| `PATCH /items/:id` | owner | edit title, note, links, tags, want_most, position, image choice |
| `DELETE /items/:id` | owner | delete item (its reservation and R2 objects go too) |
| `POST /items/:id/generate` | owner | generate a picture (daily cap) |
| `GET /l/:shareId` | anyone | the list as a visitor sees it, see below |
| `POST /l/:shareId/items/:id/reserve` | visitor | reserve; 409 if taken |
| `DELETE /l/:shareId/items/:id/reserve` | the reserver | undo |
| `GET /img/:key` | anyone | serve an R2 image with long cache headers |

**The visibility rule, in one function.** `GET /l/:shareId` builds items through
`viewItems(items, reservations, viewerHash, ownerHash)`:

- viewer is the owner → items with **no `status` key at all** (not `null`, not `"hidden"`): the same shape as
  `GET /list`. The owner's client is sent to their own list view.
- anyone else → each item gets `status: "available" | "reserved" | "mine"`.

Reserve/undo by the owner returns **404 `not found`**, the same answer as a missing item, checked before reading
the reservation, so the response can't reveal whether something is reserved. This is a pure function with its own
unit tests, and route tests check the JSON the owner actually receives.

## Link preview

- `POST /items/preview` fetches the URL (https only, 5 s timeout, ≤ 1 MB read, follows ≤ 3 redirects, refuses
  private/loopback hosts), reads `og:title`, `og:image`, `twitter:image`, `<title>` with `HTMLRewriter`, and
  returns what it found. It does not store anything.
- On save, the Worker fetches the chosen image (≤ 5 MB, `image/jpeg|png|webp|gif`) and puts it in R2, so visitors'
  browsers never contact the shop and the picture survives the shop changing its URLs.
- Width and height come from the owner's browser: the add form shows the preview image and sends its
  `naturalWidth/naturalHeight` with the save. The server clamps the ratio to between 1:2 and 2:1.
- Many shops block bots. When preview finds nothing, the form says so and offers two ways on: paste an image link
  by hand, or generate one.

## Generated pictures

- Model: Workers AI `@cf/black-forest-labs/flux-1-schnell` through the `AI` binding. Output is stored in R2 as
  `gen/<itemId>/<n>.jpg`, made once, never per view.
- When: automatically when an item is saved without any picture; otherwise only when the owner presses
  "Generate" (or "Regenerate"). Visitors have no route that generates.
- Cap: 10 generations per list per UTC day (`gen_day`/`gen_count`), checked and incremented in one SQL statement.
  Over the cap → 429 with a plain message. A site-wide cap (30 a day, a `counters` row in D1) sits above it, so
  many lists can't drain the free allowance together. (Builder's call, from the review.)
- Language: titles and notes are in Ukrainian, which the model handles poorly, so the item has an optional English
  **image hint** field ("a brass desk lamp", "a heavy wool blanket"). The prompt uses the hint when present, and
  falls back to the title otherwise. No translation step. The add form shows the hint field next to "Generate" and
  when the preview found no picture.
- Prompt: a fixed style template with the image hint (or title) and the tags filled in (no language model in between):
  half-abstract, conceptual, like artsy static music visuals; the object suggested rather than shown, flat colour
  fields, film grain, soft directional light, muted graphite and bone tones with one colour taken from the object;
  no text, no letters, no logos, no product photography. The template lives in one file with a test that checks
  user text is inserted, trimmed and length-capped.
- Aspect: the model's output is square; the tile picks tall (3:4), square or wide (4:3) from a hash of the item id,
  and the image fills it with `object-fit: cover`. `want_most` items are always wide.
- If generation fails, the item keeps no picture and shows its title set large on a graphite tile.

## Screens

```
/                  landing: one line, "Start my list" (or "Open my list" if this device has one)
/me                owner: my list, add bar on top, grid of my items, Share panel, Keep-this-link panel
/l/<shareId>       visitor: list title, tag row, grid with Reserve buttons
/#k=<key>          recovery: stores the key, goes to /me
```

Owner tile actions (in a small menu): edit, generate / use original picture, want most, move earlier / later,
delete. No drag-and-drop in v1.

Visitor tile: picture, title, note, links ("Shop ↗", or the site's host name), tags, and the button:
`Reserve` → `Reserved by you · Undo` (mine) or a quiet `Reserved` (someone else's, disabled).

## Masonry layout

CSS grid with `grid-auto-rows: 8px` and each tile's `grid-row: span N`, where N comes from the tile's width and the
image ratio (computed in JS, kept in a tiny pure function). This keeps reading order left to right, unlike CSS
columns, which matters because tag selection reorders items. `want_most` tiles span two columns when there are 3+
columns. Columns: 2 on phones, 3 from 720px, 4 from 1100px.

## Tags

- The visitor sees a row of tag pills (all tags in the list, by frequency then name). Zero or more can be on.
- With none on: owner order.
- With some on: items sorted by how many selected tags they carry (more first), ties keep owner order. Items with
  no selected tag stay below at 45% opacity.
- Selection is kept in the visitor's URL hash (`#tags=desk,books`) so a filtered view can be shared.
- `orderByTags(items, selected)` is a pure function with its own tests.
- The owner's view has no tag filter; tags are edited per item.

## Language and case

- The interface is in Ukrainian (`<html lang="uk">`). All copy lives in one `src/copy.ts` so it can be reviewed in one
  place.
- Titles and descriptions are shown **all lowercase, by design**: item titles and notes, the list title, page
  headings. Text is stored exactly as typed and lowercased at display time with CSS `text-transform: lowercase`
  (correct for Ukrainian with `lang="uk"`), so nothing is lost if the rule changes. Links, host names and the
  English image hint keep their case.

## Look

Graphite and bone as in Reshelved: background `#1c1b19`, ink `#ece7dd`, muted `#a39d92`, hairline `#3a3834`,
accent `#d9c59a`. Space Grotesk for text, Space Mono for small labels (via `@fontsource`). Hairline rules,
generous gutters, dark only.

**The twist (approved for v1): hang tags.** Each tile's text sits on a small bone-coloured paper tag that hangs from the
picture's bottom edge by a thin thread line, with a punched hole drawn in CSS. The tag holds the title, the note
and the item's tags. Reserving turns the tag over: its back is graphite with "Reserved" in mono, a short flip
(off under `prefers-reduced-motion`). For the owner the tags never turn. Generated pictures share the palette
through the prompt, so a list of mixed shop photos and generated art still reads as one set.

## Security and limits

- All writes JSON only (blocks cross-site form posts), small bodies (≤ 16 KB), zod-validated.
- Links stored and shown only if `https://`. Text rendered as text (React escapes).
- Rate limit per IP with the Workers rate-limit binding, the same idea as Reshelved: 60 writes a minute.
- `Cache-Control: no-store` on every list response.
- The preview fetcher refuses non-https URLs and private address ranges.

## Tests that must exist

0. Invite: `POST /list` without the code or with a wrong one → 403; with it → 201; viewing and reserving work
   without it.
1. `viewItems`: owner gets no `status` key on any item, even when reserved; a visitor gets available / reserved /
   mine correctly.
2. Route: the owner's `GET /l/:shareId` and `GET /list` JSON contain no `status` and no `reserv` substring at all.
3. Route: the owner's reserve/undo on own item gets 404 whether the item is reserved or not.
4. Route: a second visitor's reserve on a taken item → 409; undo by someone other than the reserver → 403.
5. `orderByTags`: none selected keeps owner order; ranking by match count; ties stable; non-matches after.
6. One list per device: two `POST /list` with the same key → same shareId.
7. Generation cap: the 11th generation that day → 429; a visitor has no generate route (404).
8. Prompt template: the image hint wins over the title when present; user text inserted, trimmed, capped.

## Left to the builder

- `@cloudflare/vitest-pool-workers` (real D1 in Miniflare) versus fakes for D1/R2/AI in `app.request` tests.
  Prefer whatever keeps `pnpm test` offline and fast.
- File layout inside `src/` and `worker/`, component split, CSS file structure.
- Exact copy on screens, as long as it stays short and plain.
- Which `HTMLRewriter` selectors and fallbacks the preview uses beyond the ones listed.
- Fractional `position` rebalancing, if ever needed.
- Wrangler resource names (D1 database, R2 bucket); the author creates them in their account. R2 is approved;
  the author enables it on their account.
- Hostname: develop against `*.workers.dev`; nothing in the code depends on the host (Origin checks compare with
  the request's own host). The author can attach a custom domain later.
