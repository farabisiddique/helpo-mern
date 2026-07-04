# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

MERN scaffold + auth + **Orders + Bids** marketplace core + **profiles** + **reviews & ratings** + **public search with filters** + **notifications** + **realtime chat** + **admin dashboard** + **wallet/escrow + multi-currency** are all in place. Logged-out visitors can browse and search orders/helpers. Logged-in users get the full lifecycle: deposit funds → post Order (**budget held in escrow at this point**, capped at wallet balance) → Helpers bid (with a platform-fee breakdown) → Seeker accepts (atomic transition that **refunds the unused budget − bid difference** to the Seeker) → Helper **submits the work** (finishing notes + file attachments) → Seeker reviews and either **requests a revision** (notes + files, bounces it back to the Helper to resubmit) or **marks it done & releases payment** (which **releases escrow minus the platform fee** to the Helper) → both parties leave reviews → in-app bell + `/notifications` page show every state change. Cancelling an open order refunds the held budget. Helpers withdraw their balance. Amounts display in each user's currency (USD/EUR/BDT) over a USD base.

The **payment gateway is a simulation** (`server/src/lib/gateway.js`) — it validates cards (Luhn + test numbers) and moves no real money, so deposit/withdrawal work free and keyless from any country. A real provider implements the same `charge`/`payout` interface; nothing in the wallet/escrow core changes. See the Wallet section below.

**One-account-both-roles**: the User model has no `role` field by design — any authenticated user can post Orders and place Bids. Don't add role gates.

**The bid-acceptance transaction is the most important piece of code in the app.** It lives in `server/src/routes/bids.js` (`POST /api/bids/:id/accept`) inside a `mongoose.startSession() + session.withTransaction()` block. It atomically: (1) rejects all sibling pending bids on the order, (2) flips this bid to `accepted`, (3) sets `order.status = 'in_progress'`, `order.helperId`, `order.acceptedBidId`, `order.agreedCommission`. If you ever change this code, keep all four operations inside the same transaction. **The escrow adjustment now lives in this same transaction.** Note the escrow timing: the full budget (`maxCommission`) is held when the order is *created* (see `POST /api/orders`), not when a bid is accepted. So acceptance does NOT debit again — it *refunds* the difference: `credit(seeker, order.escrowCents − toCents(bid.amount), {type:'refund'}, session)` and sets `order.escrowCents` down to the agreed bid. The release counterpart is in `routes/orders.js` `POST /:id/verify` (releases to helper minus fee) and the refund-on-cancel is in `POST /:id/cancel` — all wrapped in transactions.

## Product: HELPO

HELPO is a web platform that connects two roles around requests for help:

- **Seeker** — posts an **Order** describing the help they need (type, description, maximum commission they're willing to pay).
- **Helper** — browses Orders and places **Bids** (the commission they'd accept to fulfill the Order).

Core lifecycle of an Order:

1. Seeker posts an Order with a max commission.
2. Any Helper may bid on it. The Seeker sees all bids and can chat with bidders, view their profile (reviews, ratings, expertise, completed-orders count, location, basic info), and reject individual bids.
3. When the Seeker **accepts** a bid, all other bids on that Order are automatically rejected and the accepted bid is persisted as the binding agreement.
4. Helper performs the work and **submits a delivery** (finishing notes + attached files). The Order moves to **completed** (awaiting review). The Seeker can **request a revision** (notes + files) any number of times, which bounces the Order back to `in_progress` for the Helper to resubmit. (`Submission` model + `POST /:id/submit` and `POST /:id/revision` in `orders.js`.)
5. Seeker **verifies** ("mark work done & release payment"). Only then is the agreed commission released to the Helper's wallet.
6. The platform takes a **10% fee** of the commission paid to the Helper.
7. Helpers withdraw their balance via payment gateways, subject to a configurable minimum-withdrawal threshold.

Both roles can edit their profile (avatar, portfolio uploads, basic info).

### Domain entities

Built: `User` (no `role` field — same account can seek and help), `Order`, `Bid`, `Review` (rating + text on a verified Order), `Notification`, `Wallet` + `WalletTransaction`, `Submission` (delivery / revision-request timeline on an Order).

Planned: `Message` / `ChatThread`, `WalletTransaction` (escrow hold, release, platform fee, withdrawal), `Withdrawal`.

### Invariants worth enforcing in code

- Accepting a bid is an atomic state transition: the accepted bid → `accepted`, all sibling bids on the same Order → `rejected`, Order → `in_progress`. Don't model it as separate writes that can partially fail.
- Funds release happens only on Seeker verification, not on Helper "completed" mark — the two states are distinct on purpose.
- The 10% platform cut and the minimum-withdrawal amount should be configuration, not hard-coded magic numbers, since they will change.
- A Bid amount must be ≤ the Order's max commission at time of bid.

## Stack

**MERN**: MongoDB + Express + React + Node.js. When scaffolding:

- Keep `client/` (React) and `server/` (Express + Mongoose) as separate workspaces so they can be deployed independently.
- Real-time chat between Seeker and Helper will need either Socket.IO on the Express server or a polling fallback — pick one and stay consistent.
- File uploads (profile pictures, portfolios) should go to object storage (S3-compatible), not the app server's local disk.

## Commands

All commands run from the repo root unless noted. Shell is PowerShell on Windows.

| Action | Command |
|---|---|
| Install everything (root + server + client) | `npm run install:all` |
| Run both server and client in dev | `npm run dev` |
| Run only the server | `npm run dev --prefix server` |
| Run only the client | `npm run dev --prefix client` |
| Production build of the client | `npm run build --prefix client` |
| Run server in production mode | `npm start --prefix server` |

No lint, typecheck, or test commands yet — add them as those tools land and update this table.

## Architecture

- **`client/`** — Vite + React app, served on port `5173`. Vite proxies `/api/*` to the Express server (`vite.config.js`), so frontend code can `fetch('/api/...')` without CORS friction in dev. Env vars must be `VITE_`-prefixed to reach the browser bundle.
- **`server/`** — Express app, served on port `5000`. Entry is `server/src/index.js`. Mongoose connection is in `server/src/config/db.js`; routes live under `server/src/routes/`, models under `server/src/models/`, middleware under `server/src/middleware/`. The server intentionally **starts even when MongoDB is unreachable** — it logs a warning and serves HTTP so the dev loop isn't blocked by a down DB. Don't add an `process.exit` on Mongo failure without thinking about that.
- **Auth flow**: `POST /api/auth/register` and `/login` return `{ token, user }`. The client stores the JWT in `localStorage` (key `helpo.token`) via `client/src/api/client.js`. Every subsequent `api()` call attaches `Authorization: Bearer <token>`. Server-side, `server/src/middleware/requireAuth.js` decodes the JWT and sets `req.userId` (just the id, not the full user — fetch the user only when you need it). For routes that should be browsable to logged-out visitors but still know the viewer when signed in, use `server/src/middleware/optionalAuth.js` instead — it sets `req.userId` if the token is valid, otherwise lets the request through anonymously.
- **Public vs auth'd routes**: search and read-only endpoints (`GET /api/orders`, `GET /api/orders/:id`, `GET /api/users/search`, `GET /api/users/:id`, `/users/:id/reviews`, `/users/:id/orders/...`, `GET /api/reviews/featured`) are public so anyone can browse and search. Routes that mutate state (`POST /api/orders`, all bid endpoints, `PATCH /api/users/me`, etc.) and personal collections (`/orders/mine`, `/bids/mine`) require auth. **Route ordering matters** in `routes/orders.js` and `routes/users.js`: literal segments like `/mine`, `/search`, `/:id/complete` are declared *before* the catchall `/:id`, otherwise `:id` swallows them.
- **Don't put `router.use(requireAuth)` in routers mounted at `/api`** (currently `bids.js` and `reviews.js`). Express enters a router as soon as the mount prefix matches; a router-level middleware will fire for every `/api/*` request, even ones that belong to a *different* router declared after it (e.g. `/api/users/search` would be 401'd by a global `requireAuth` in `bids.js` before the request ever reaches `usersRouter`). Apply `requireAuth` per-route instead.
- **Notifications** are created by `notify(...)` in `server/src/lib/notifications.js` and called from the bid / order / review handlers *after* the main mutation succeeds. The helper logs and swallows its own errors — a notification failure should never break the underlying operation. Self-notifications (actor === recipient) are silently skipped. The client-side `NotificationsBell` polls `GET /api/notifications` every 30s and on window focus.
- **DNS workaround**: `server/src/index.js` calls `dns.setServers(['8.8.8.8','1.1.1.1'])` near the top. This is **load-bearing** on the user's network — the local DNS resolver refuses the SRV lookup that `mongodb+srv://` URIs need. Don't remove it.
- **Root `package.json`** uses `concurrently` to run both dev servers from one terminal.
- **Two `.env` files** (`server/.env` and `client/.env`) — both git-ignored, each has a `.env.example` next to it. Add new config keys to both files when you introduce them.

Notes for features still on the roadmap — capture details here when they land, not in README:

- **Chat sockets** — Socket.IO server adapter, room naming convention (one room per Seeker↔Helper bid pair?), auth on `connection`.
- **File uploads** are local-disk for now (`server/uploads/` served at `/uploads/<filename>`, 5 MB limit, JPEG/PNG/WebP/GIF). `multer` config in `server/src/middleware/upload.js`, route in `server/src/routes/uploads.js` (`POST /api/uploads`, returns `{ url }`). Vite dev proxy forwards `/uploads/*` to the API server. Acceptable on a VPS with persistent disk; **breaks on ephemeral hosts** (Render free, Railway, Fly, Heroku) — switch to S3/R2/Cloudinary before deploying there.

---

## What's built — feature-by-feature inventory

This section is the contributor's quick map of what already works. Pair it with the API table in `README.md` (which lists every endpoint and which require auth).

### 1. Auth (email + password OR Google, JWT) + email verification + password reset
- **Server**: `server/src/models/User.js`, `server/src/routes/auth.js`, `server/src/middleware/{requireAuth,optionalAuth}.js`, `server/src/lib/mailer.js`. Passwords hashed with bcrypt; JWT signed with `JWT_SECRET` (env), expires in `JWT_EXPIRES_IN`.
- **Google sign-in**: client uses `@react-oauth/google`'s `<GoogleLogin>` (rendered by `client/src/components/GoogleSignInButton.jsx`), server verifies the ID token via `google-auth-library` (`OAuth2Client.verifyIdToken`) in `POST /api/auth/google`. Find-or-create by `googleId`, falling back to email auto-link. Same Client ID goes in both `GOOGLE_CLIENT_ID` (server `.env`) and `VITE_GOOGLE_CLIENT_ID` (client `.env`); the Google Cloud OAuth client must whitelist `http://localhost:5173` (and any prod URL) under **Authorized JavaScript origins**.
- **OAuth-only accounts**: `passwordHash` is nullable; users who sign up via Google have no password. Password login on these accounts returns 401 `{ code: 'oauth_only_account' }`. They can still set a password via the forgot-password flow if they want dual-auth.
- **Hard block on unverified emails**: `POST /auth/register` creates the user with `emailVerified=false` and emails a verify link — it does **not** return a JWT. `POST /auth/login` returns 403 `{ code: 'email_not_verified' }` until verified. Verified users get the JWT.
- **Tokens** (verify + reset) are stored as SHA-256 hashes on the User document (`emailVerifyTokenHash`, `passwordResetTokenHash`, both `select: false`). The raw token goes in the email URL; on incoming requests we hash and compare. Expiries: 24h for verification, 1h for reset.
- **Endpoints**: `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password`, `POST /auth/reset-password`. The `forgot` and `resend` endpoints always return 200 to avoid leaking account existence. `verify-email` and `reset-password` issue a fresh JWT on success so the client transitions straight into a logged-in state via `adoptSession`.
- **Mailer**: nodemailer over SMTP, credentials from env (`SMTP_HOST/PORT/USER/PASS/SECURE`, `MAIL_FROM`). If `SMTP_HOST` is blank, the mailer falls back to logging the email body (including the link) to the console — perfect for local dev without an account. Recommended free providers: Brevo (300/day), MailerSend (3k/month), Gmail with an app-password.
- **Client**: `client/src/auth/AuthContext.jsx` (hook with `login` / `register` / `logout` / `refresh` / `adoptSession`), token stored in `localStorage` key `helpo.token`, auto-attached by the `api()` wrapper in `client/src/api/client.js`. The api wrapper attaches `err.status`, `err.code`, `err.data` to thrown errors so callers can branch on response codes. Pages: `Register` (post-submit shows a "check your email" panel with a resend button), `Login` (handles `email_not_verified` inline with resend button, "Forgot Password?" links to `/forgot-password`), `VerifyEmail`, `ForgotPassword`, `ResetPassword`.

### 2. Orders + Bids marketplace core (full lifecycle)
- **Models**: `Order` (statuses `open | in_progress | completed | verified | cancelled`), `Bid` (statuses `pending | accepted | rejected | withdrawn`, partial unique index on pending-bids per `(orderId, helperId)`).
- **Routes**: `routes/orders.js` and `routes/bids.js`. The `bids` router is mounted at `/api` because it owns both `/orders/:orderId/bids` and `/bids/...` paths.
- **Atomic acceptance**: `POST /api/bids/:id/accept` uses `mongoose.startSession()` + `withTransaction()` to flip the accepted bid → `accepted`, all siblings → `rejected`, and the order → `in_progress` (with `helperId`, `acceptedBidId`, `agreedCommission`) in one go. **This transaction is the load-bearing contract of the marketplace** — keep all four operations inside the same session.
- **Client pages**: `OrderNew`, `OrdersBrowse`, `OrdersMine`, `OrderDetail` (three conditional views: Seeker / assigned Helper / Bidder), `BidsMine`.

### 3. Profiles (view + edit)
- **Server**: `routes/users.js`. Public `GET /:id` returns profile + computed stats (`avgRating`, `reviewCount`, `helpedDone`, `soughtDone`). `PATCH /me` (auth) updates whitelisted fields (`name`, `designation`, `bio`, `location`, `avatarUrl`, `coverUrl`, `skills[]`, `portfolio[]`, `socials{}`). Portfolio is capped at 24 image URLs server-side.
- **Client**: `pages/Profile.jsx` (cover photo, circular avatar with initials fallback, stats table, skills chips, socials, four tabs: Reviews / Portfolio / Help Done / Help Received — Portfolio renders a click-to-zoom lightbox grid) and `pages/ProfileEdit.jsx` (form covering all editable fields, with file-upload widgets for avatar, cover, and portfolio gallery — multi-select, parallel upload, per-image remove).

### 4. Reviews & ratings
- **Model**: `Review` (`orderId`, `reviewerId`, `revieweeId`, `rating 1-5`, `text`). Unique on `(orderId, reviewerId)` so each party can review at most once per order.
- **Routes**: `POST /api/orders/:orderId/reviews` (server picks the reviewee from the order; only allowed once the order is `verified` and only by the seeker or helper). Public `GET /api/users/:id/reviews` and `GET /api/reviews/featured` (recent 4★+ for the home-page testimonials carousel).
- **Client**: integrated into `OrderDetail` (review form appears when the order is verified and the viewer hasn't reviewed yet) and `Profile.jsx` (Reviews tab). Real average rating + count replaces the placeholder stars.
- **Stars**: `client/src/components/Stars.jsx` exports `<Stars value>` (read-only, with half-star) and `<StarsInput value onChange>` (interactive).

### 5. Search & filters (public)
- **Server**: 
  - `GET /api/orders` — `?q`, `?category`, `?location` (joins through seeker), `?minPrice`, `?maxPrice`, `?status`, `?sort=newest|priceAsc|priceDesc|oldest`. Excludes the viewer's own orders when signed in.
  - `GET /api/users/search` — `?q` (name/designation/bio/skills/categories/location), `?location`, `?skill` (slug), `?category` (slug), `?minRating`, `?role=helper|seeker` (seeker filter requires `soughtDone > 0`), `?minHelpedDone`, `?minSoughtDone`, `?sort=topRated|newest|mostHelped|mostPosted`. Response enriches each user with `avgRating`, `reviewCount`, `helpedDone` (verified orders helped on), and `soughtDone` (any orders posted) — used for filtering AND for display on the unified search page.
- **Unified search page**: `client/src/pages/Search.jsx` at `/search` is the primary entry point. Three kind tabs (Orders / Helpers / Seekers) sit above the filter bar; switching tabs preserves `q` and drops kind-specific params from the URL. Each kind has its own filter bar — Orders: category/location/min-max budget/status/sort; Helpers: category/skill/location/min rating/min orders helped/sort; Seekers: location/min orders posted/sort. URL-driven via `useSearchParams` so every state is shareable. Hero search on Home routes to `/search?kind=helpers&q=...`. The older `/orders` (`OrdersBrowse.jsx`) and `/helpers` (`HelpersBrowse.jsx`) pages still exist as kind-specific direct entries.
- **Auth model**: search endpoints, public profile reads, and order-detail reads use `optionalAuth` (anyone can browse; logged-in users get personalised filtering and bid visibility). Mutations remain auth-gated.

### 6a. Realtime chat (Socket.IO)
- **Models**: `ChatThread` (`orderId`, `seekerId`, `helperId`, `lastMessageAt`, `lastMessageText`, `lastMessageSenderId`, `seekerUnread`, `helperUnread`; unique on `(orderId, helperId)`), `Message` (`threadId`, `senderId`, `text`).
- **Routes**: `server/src/routes/chat.js` mounted at `/api/chat` — `GET /threads`, `GET /unread`, `POST /threads` (create-or-fetch, idempotent via `findOneAndUpdate` upsert), `GET /threads/:id`, `GET /threads/:id/messages` (paginated with `?before=<msgId>`), `POST /threads/:id/messages`, `POST /threads/:id/read`. Authorization: a thread can only exist between the order's seeker and a helper who has placed a bid on that order — checked via a `Bid.exists` query at thread creation, and via `userInThread()` on every subsequent call.
- **Socket layer**: `server/src/lib/socketServer.js` attaches Socket.IO to the underlying `http.Server` (built around the Express app in `index.js`). JWT auth on the handshake (`socket.handshake.auth.token` → verified against `JWT_SECRET`). On connect, each user joins room `user:<userId>` so emits reach every tab/device. The chat routes call `emitToUser(senderId, ...)` AND `emitToUser(recipientId, ...)` after a send so the sender's other tabs also update.
- **Client**: `client/src/lib/socket.js` (lazy singleton — connects on login, disconnects on logout, both driven by `AuthContext`), `client/src/hooks/useChatSocket.js` (component-scoped `socket.on/off`). Pages: `ChatInbox` (`/messages`) lists threads with avatars, previews, unread badges, time-ago labels, and a friendly empty state. `ChatThread` (`/messages/:id`) renders speech-bubble messages (mine right/black, theirs left/white-bordered), date dividers ("Today" / "Yesterday" / weekday / date), auto-scroll to bottom, Enter-to-send (Shift+Enter for newline), and a sticky composer at the bottom. Marks-read on open. Bid cards on `OrderDetail.jsx` get a "Message" button that calls `POST /api/chat/threads` then routes to the new thread. Navbar's old disabled chat icon was replaced by `ChatBell` — a live unread badge that updates via socket and on window focus.
- **Vite dev proxy**: `client/vite.config.js` forwards `/socket.io/*` to `localhost:5000` with `ws: true` — without `ws: true` the websocket upgrade silently fails and falls back to polling.
- **What's NOT here** (deliberately, v1): typing indicators, attachments/images, read-receipt ticks on each message, free-form DMs unanchored from an order, push notifications.

### 6b. Notifications (in-app, polled)
- **Model**: `Notification` (`userId`, `actorId`, `type`, pre-rendered `title`, `link`, `read`). Types: `bid_placed`, `bid_accepted`, `bid_rejected`, `order_completed`, `work_submitted`, `revision_requested`, `order_verified`, `order_cancelled`, `review_received`.
- **Helper**: `server/src/lib/notifications.js` exports `notify({...})`. Skips self-notifications, swallows its own errors so a notification failure never breaks the parent route. Called *after* the main mutation succeeds in `bids.js`, `orders.js`, and `reviews.js`.
- **Routes**: `GET /api/notifications` (list + `unreadCount`), `POST /:id/read`, `POST /read-all`.
- **Client**: `NotificationsBell` in the navbar (red unread badge, dropdown with last 15, polls every 30 s + on window focus, sticky "View all" link) and a full `/notifications` page with **All / Unread** tabs and time-grouped sections (Today / Yesterday / This week / Earlier).

### 7. Design system + UI shell
- **Bootstrap 5.3 + bootstrap-icons + Inter** (Google Fonts). Loaded in `client/src/main.jsx`.
- **HELPO-specific styles** in `client/src/index.css`: black/white buttons, sectioned home page, profile cover/pane layout, status pills, empty cards.
- **NavBar** in `App.jsx`: transparent over the Home hero, turns black on scroll or on non-Home pages. Logged-in users get a profile dropdown with View/Edit profile, Browse, Find helpers, Post request, My bids, Logout.
- **Static assets** live in `client/public/img/` (cover, avatars, hero, slider, reviewer headshots).

### 7. Admin dashboard (separate auth)
- **Models**: `Admin` (own collection, own login — NOT a User with a role flag), `Setting` (singleton doc with `key: 'global'`; admin-owned, NOT env-controlled — read everywhere via `server/src/lib/settings.js → getSettings()`, which falls back to `DEFAULT_PLATFORM_FEE_PERCENT` / `DEFAULT_MIN_WITHDRAWAL_AMOUNT` constants when the DB is empty), `Category` (slug/name/description/iconName/sortOrder/active + `pending` + `proposedBy`; slug is immutable because orders reference it as a plain string).
- **User-proposed categories**: `POST /api/categories` (auth) lets any user submit an "Other" category text. Server slugifies it, creates a Category with `pending: true, active: false, proposedBy: req.userId`, and returns it. The slug attaches to the proposer's profile immediately but stays invisible to others until an admin approves via `POST /api/admin/categories/:id/approve` (flips pending=false + active=true). Rejecting just `DELETE`s — the route also `$pull`s the slug from every User's `categories` array so we don't leave dead references. `GET /api/categories/mine?slugs=a,b,c` lets the profile-edit UI render names for slugs the user already has (including pending ones the user proposed; other users' pending ones are filtered out server-side).
- **Skills mirror Categories exactly**: `Skill` model + `/api/skills` (public list, propose, mine) + `/api/admin/skills` (CRUD + approve), same pending/approval lifecycle. `User.skills` now stores slugs referencing the Skill collection rather than free-text. The shared `client/src/components/TagMultiSelect.jsx` powers both `CategoryMultiSelect` and `SkillMultiSelect` — both are thin wrappers that just pass `basePath` and response-shape keys.
- **Auth**: admin JWTs are signed with the same `JWT_SECRET` but carry `kind: 'admin'`. `server/src/middleware/requireAdmin.js` rejects tokens without that claim. Admin sessions are stored under `localStorage.helpo.admin.token` on the client (separate from `helpo.token`) so a person can be logged in as admin + regular user simultaneously in the same browser.
- **Routes**: `server/src/routes/admin.js` mounted at `/api/admin` — `POST /auth/login`, `GET /auth/me`, `GET /stats`, `GET/PATCH /settings`, `GET/POST/PATCH/DELETE /categories`, `GET /users`, `GET /orders`. Public `GET /api/categories` (only active, sorted) lives in `server/src/routes/categories.js` and is what `OrderNew.jsx` uses to populate its `<select>`.
- **Client**: `client/src/admin/` holds the admin-specific shell — `AdminAuthContext`, `adminApi.js`, `AdminLayout` (dark sidebar), `AdminRequireAuth`. Pages live under `client/src/pages/admin/` — Login / Dashboard (stat cards + bars) / Categories (CRUD with inline form) / Settings / Users / Orders. The consumer `<NavBar>` returns `null` on `/admin/*` paths so admin pages get a clean shell.
- **Demo login**: `admin@helpo.test` / `helpo1234`, seeded automatically. Default categories + Settings doc are also seeded.

### 7b. Wallet, escrow & multi-currency
- **Base currency is USD.** All money is stored as **integer USD cents** in the wallet/ledger code (`server/src/lib/money.js` — `toCents`/`fromCents`). `Order.maxCommission` / `Bid.amount` stay as USD numbers; convert at the boundary. EUR/BDT are **display-only** conversions, never stored. Order/bid amounts are entered and stored in USD so the escrow value is locked at accept-time and FX drift can't corrupt the ledger.
- **Models**: `Wallet` (`{ userId (unique), availableCents }`), `WalletTransaction` (immutable ledger — signed `amountCents`, `balanceAfterCents`, `type ∈ {deposit, withdrawal, escrow_hold, escrow_release, platform_fee, refund}`, `providerRef`, `meta`; `platform_fee` rows have `userId: null` — accounting-only). `Order` gained `escrowCents` + `escrowStatus ∈ {none, held, released, refunded}`. `User` gained `currency ∈ {USD, EUR, BDT}`.
- **`server/src/lib/wallet.js` is the ONLY place that mutates balances.** `credit`/`debit`/`holdEscrow`/`releaseEscrow` each write a ledger row + update the wallet in the **same Mongo session** the caller passes. Negative balances throw `402 insufficient_funds`. `releaseEscrow(helper, gross, feePercent, …)` credits the helper `gross − fee` and books a `platform_fee` row.
- **Escrow lifecycle** (all inside Mongo transactions): **hold** at order creation in `orders.js` `POST /` — debits the Seeker the full `maxCommission` (so posting requires balance ≥ budget; throws `402 insufficient_funds` otherwise) and sets `order.escrowStatus='held'`. **Accept** in `bids.js` *refunds* `escrow − bid` to the Seeker and reduces `order.escrowCents` to the agreed bid. **Verify** in `orders.js` `POST /:id/verify` releases the held amount to the helper minus the platform fee. **Cancel** in `orders.js` `POST /:id/cancel` refunds the held budget. The fee % comes from admin Settings via `getSettings()` (not env).
- **Gateway** (`server/src/lib/gateway.js`): **simulated** `charge`/`payout`. Validates card with Luhn + a decline test number (`4000000000000002`); `4242424242424242` succeeds. No keys, no real money, works anywhere. Swap in a real provider by implementing the same two functions — the wallet/escrow core is untouched.
- **FX** (`server/src/lib/fx.js`): live keyless rates from `open.er-api.com` (override `FX_API_URL`), cached 1h in memory + last-good persisted on the `Setting` doc, with a hard-coded fallback. `getRates()` returns `{ USD:1, EUR, BDT }`.
- **Routes**: `server/src/routes/wallet.js` at `/api/wallet` (all auth) — `GET /` (balance + min withdrawal), `GET /transactions` (paginated), `POST /deposit` (`{amount, card}`), `POST /withdraw` (`{amount, destination}`). `server/src/routes/public.js` at `/api` — public `GET /settings/public` (fee % + min withdrawal, for the bid breakdown) and `GET /fx/rates`.
- **Client**: `client/src/lib/money.js` (`formatMoney`, `currencyForLocation`), `client/src/context/CurrencyContext.jsx` (fetches `/fx/rates` once; exports `useCurrency()` + the `<Money usd={…} />` component, which shows the viewer's currency with "≈ $X" base for non-USD). `pages/Wallet.jsx` (`/wallet`) has deposit (card form), withdraw, and transaction history. `components/BidBreakdown.jsx` shows You bid / Platform fee / You receive on the bid form. `ProfileEdit` has a currency selector with a "From location" suggestion. Money displays across OrderDetail/OrdersBrowse/OrdersMine/Search/Profile/BidsMine use `<Money>`. Admin pages stay in USD.
- **NOT here (v1)**: real money, disputes/refunds, partial releases, true multi-currency balances, push-to-card payouts. The gateway is a stub.

### 7c. Work submission, revision & release
- **Model**: `Submission` (`orderId`, `type ∈ {delivery, revision_request}`, `authorId`, `text`, `attachments:[{url,name,size,mime}]`). Forms the delivery timeline between the two parties.
- **Status mapping** (no new Order statuses): `in_progress` = Helper working/revising; `completed` = work delivered, awaiting the Seeker's review. The loop can repeat: submit → revision → resubmit → … → release.
- **Routes** (`orders.js`): `POST /:id/submit` (Helper, `in_progress → completed`, creates a `delivery`; `/complete` kept as an alias), `POST /:id/revision` (Seeker, `completed → in_progress`, creates a `revision_request`), and the timeline is returned on `GET /:id` only to the Seeker or assigned Helper. Releasing payment is still `POST /:id/verify`.
- **Attachments**: `POST /api/uploads/file` (`uploadAttachment` multer in `middleware/upload.js`) — broader allowlist than the image-only `POST /api/uploads` (PDF/Office/zip/text), 25 MB. Returns `{ url, name, size, mime }`. Server re-validates attachments (`cleanAttachments` in `orders.js`: must point at `/uploads/`, capped at 12).
- **Client**: `components/AttachmentUploader.jsx` (multi-file), `components/SubmissionTimeline.jsx` (+ `AttachmentList`), and a shared `SubmissionForm` inside `OrderDetail.jsx`. Helper sees **Submit/Resubmit work**; Seeker sees **Mark work done & release payment** + **Request a revision**; both see the timeline. Notifications: `work_submitted` → seeker, `revision_requested` → helper.

### 7d. Location & "helpers near me" map search (Uber-style radius)
- **Goal**: browse available helpers on a map within a radius of a point, like Uber's driver view. Only **helpers** are shown (seekers set a location too, but aren't listed on the map).
- **Availability rule (product decision)**: a helper is "available" and appears on the map **iff they have set a location** (i.e. have a `geo` point). No online/offline toggle, no presence — set a location, you're on the map.
- **Map stack (keyless, no API key)**: **Leaflet + react-leaflet** on the client with **OpenStreetMap** tiles; geocoding via **OpenStreetMap Nominatim**, proxied through our server. Matches the project's free/keyless philosophy (like the simulated gateway). Swapping to Google/Mapbox later means reimplementing `server/src/lib/geocode.js` + the client map components; nothing else changes.
- **Model**: `User.geo` is a GeoJSON `Point` (`{ type:'Point', coordinates:[lng, lat] }` — **[lng, lat] order**, GeoJSON spec, NOT [lat,lng]). A `2dsphere` index (`userSchema.index({ geo: '2dsphere' })`) powers the radius query. The subdoc + `coordinates` both default to `undefined` so users without a location aren't written with an empty `coordinates:[]` (which would break the sparse index). `toPublicJSON()` exposes **rounded** `lat`/`lng` (~110 m, `round3`) so we never publish an exact home pin.
- **Geocode proxy** (`server/src/lib/geocode.js` + `routes/geo.js` at `/api/geo`, public): `GET /search?q=` (place→candidates) and `GET /reverse?lat=&lng=` (coords→label). Server sets a Nominatim-required `User-Agent`/`Referer` and caches results in memory (their policy asks callers to cache + stay ~1 req/s). Optional env overrides `NOMINATIM_URL` / `NOMINATIM_USER_AGENT`.
- **Radius search**: `GET /api/users/nearby?lat=&lng=&radiusKm=` (default 5 km, capped 50; `optionalAuth` so the viewer is excluded via `_id $ne`). Uses a `$geoNear` aggregation (must be the first stage; returns `distanceMeters`), then enriches with rating + `helpedDone` like `/users/search`. Optional `?q/?skill/?category` refinements. **Declared before the `/:id` catchall** in `users.js` so "nearby" isn't parsed as an id. Only users with a `geo` point can match.
- **PATCH /me** now accepts `lat`/`lng` alongside `location`; valid pair → sets `geo`, blank/invalid → `$unset geo` (drops the helper off the map).
- **Client**:
  - `client/src/lib/geo.js` — `geocodeSearch`, `reverseGeocode`, `getBrowserLocation` (browser Geolocation API for "use my location"; needs HTTPS or localhost + consent), `formatDistance`, `DEFAULT_CENTER` (Boston), `RADIUS_OPTIONS`.
  - `components/PlaceAutocomplete.jsx` — debounced location typeahead + "My location" button; emits `{label,lat,lng}`. Shared by the search page and the profile picker.
  - `components/HelperMap.jsx` — Leaflet map: radius `Circle`, centre marker, helper markers, popups. Uses **`L.divIcon` HTML pins** (styled in `index.css`: `.helper-pin`, `.center-pin`) to avoid Leaflet's broken default-marker-image issue under Vite. `FitToRadius` recenters/zooms to the circle.
  - `components/LocationPicker.jsx` — profile location field: autocomplete + a small map with a **draggable pin** (drag → reverse-geocode to relabel). Used in `ProfileEdit`.
  - `pages/NearbyHelpers.jsx` at **`/nearby`** — the main experience: location box + radius select, distance-sorted list on the left, sticky map on the right, hover/click syncs list↔map. URL-driven (`?lat&lng&radiusKm&place`) so a search is shareable. Linked from the navbar ("Nearby") and the profile dropdown.
- **Leaflet CSS** is imported once in `client/src/main.jsx` (`leaflet/dist/leaflet.css`). OSM tiles load directly from the browser (no proxy needed).
- **NOT here (v1)**: live driver-style movement, ETA/routing, per-helper "available now" toggle (availability == has-a-location), address privacy beyond coordinate rounding.

### 8. Demo data (seeder)
- `npm run seed` (or `npm run seed --prefix server`) wipes all collections and creates: 8 users (with designations, skills, socials, two with EUR/BDT display currency, and **map coordinates** — 6 clustered around Boston within 5 km, plus Denver & Miami for out-of-radius variety), 14 orders covering every status, 22+ bids covering every status, 12+ reviews with mutual ratings, 8 notifications, plus a **wallet per user** with a starting deposit (demo: $1000) and escrow flags set on active/verified orders. Recommended login: `demo@helpo.test` / `helpo1234`. Try `/nearby` with a "Boston, MA" search to see the map populated.

### 9. Operational notes
- **DNS workaround** in `server/src/index.js` (`dns.setServers(['8.8.8.8','1.1.1.1'])`) is **load-bearing** on the user's network — local resolver refuses SRV lookups for `mongodb+srv://`. Don't remove.
- **`JWT_SECRET`** in `server/.env` is still a placeholder — replace before any sensitive deploy.
- **Server keeps running** if Mongo fails to connect (logs warning, continues serving HTTP) — intentional for dev DX.

## Decisions baked in (don't relitigate without asking)
- **JavaScript, not TypeScript.** Vite for React. CommonJS on server. npm.
- **One account, both roles.** No `role` field on User. Don't add role gates anywhere.
- **JWT in `localStorage`** (key `helpo.token`), not an httpOnly cookie. Revisit before launch if XSS hardening matters.
- **Bids in their own collection**, not embedded in Order — they're queried by Helper too (`/bids/mine`), and embedded arrays would grow unbounded.
- **Bid acceptance uses a Mongo transaction.** Atlas free tier supports it because clusters are replica sets.
- **Search is public** — anyone can browse orders and helpers. Mutations require auth.
- **Bootstrap 5 + custom CSS in `index.css`**, not Tailwind / MUI / Chakra. Restyle by editing the `:root` tokens and the helpoTemp-derived classes.
- **Notifications are polled, not pushed.** Real-time can come with the chat layer later.
- **Money is single-base-USD with display conversion.** Wallet/ledger amounts are integer USD cents; EUR/BDT are display-only. Don't store non-USD amounts or add per-currency balances without revisiting this.
- **Payment gateway is a simulation behind `lib/gateway.js`.** To integrate a real provider, implement `charge`/`payout` there — do not scatter provider calls through the wallet/escrow code.
- **Maps/geocoding are keyless (Leaflet + OpenStreetMap + Nominatim).** Don't add a paid map SDK/API key without asking. Geocoding is isolated in `server/src/lib/geocode.js`; swap providers there. `User.geo` coordinates are stored `[lng, lat]` (GeoJSON) — never flip to `[lat, lng]`.
- **Helper "availability" for the map == having set a location.** No online/offline toggle or presence tracking. Don't gate map visibility on anything else without asking.

## What's next on the roadmap

- **Real payment provider** — implement `charge`/`payout` in `server/src/lib/gateway.js` against a real gateway (and add async settlement/webhook reconciliation if the provider isn't synchronous). The wallet/escrow core should not need changes.
- **Disputes & refunds** — there's no path to reverse a held/released escrow yet (orders can't be cancelled after acceptance). Add a dispute flow + `refund` ledger usage.
- **Lint / typecheck / tests** — none configured yet. Add ESLint + a test runner; the money code especially deserves unit tests.
