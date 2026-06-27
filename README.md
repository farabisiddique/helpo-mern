# HELPO

Web platform that connects **Seekers** (people who need help) with **Helpers** (people who can provide it). Seekers post Orders, Helpers bid on them, the Seeker accepts a bid, work is done, payment is released minus a 10% platform fee.

Built with the **MERN** stack: MongoDB, Express, React (Vite), Node.

---

## Prerequisites

- **Node.js 18+** (check with `node -v`)
- **npm 9+** (ships with Node)
- **MongoDB** — either:
  - a local install ([download](https://www.mongodb.com/try/download/community)), or
  - a free **MongoDB Atlas** cluster ([atlas](https://www.mongodb.com/cloud/atlas/register))

---

## First-time setup

From the project root:

```powershell
npm run install:all
```

This installs dependencies in three places: root (for `concurrently`), `server/`, and `client/`.

If that script fails on your shell, run them one at a time:

```powershell
npm install
npm install --prefix server
npm install --prefix client
```

---

## Configuration (`.env` files)

Two `.env` files ship with placeholder values — edit them, don't commit them. They are git-ignored.

### `server/.env`

| Key | Purpose |
|---|---|
| `PORT` | Port the Express API listens on. Default `5000`. |
| `NODE_ENV` | `development` or `production`. |
| `CLIENT_ORIGIN` | Allowed CORS origin. Set to your client URL. |
| `MONGO_URI` | Mongo connection string (local or Atlas). |
| `JWT_SECRET` | **Change this.** Long random string used to sign JWTs. |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `7d`, `1h`. |
| `SMTP_HOST` | SMTP server for outgoing email (verification + password reset). Leave blank in dev to log links to the console. |
| `SMTP_PORT` | SMTP port. `587` for STARTTLS, `465` for implicit TLS. |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials. |
| `SMTP_SECURE` | `true` for port 465, `false` otherwise. |
| `MAIL_FROM` | "From" header. Some providers require a verified sender. |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID (Web application). Leave blank to disable the "Continue with Google" button. |

A reference copy lives at `server/.env.example`.

> Platform fee % and minimum withdrawal amount are **not** in `.env` — they're admin-managed at `/admin/settings`. Built-in defaults (used until an admin saves a value) live in `server/src/lib/settings.js`.

### `client/.env`

| Key | Purpose |
|---|---|
| `VITE_API_URL` | Where the React dev server proxies `/api/*` requests to. Default `http://localhost:5000`. |
| `VITE_GOOGLE_CLIENT_ID` | Same OAuth Client ID as the server's `GOOGLE_CLIENT_ID`. Must match exactly. |

A reference copy lives at `client/.env.example`.

> Vite only exposes env vars prefixed with `VITE_` to the browser bundle. Anything else stays private.

---

## Running locally

Start both the API and the React app together:

```powershell
npm run dev
```

This runs `concurrently` and gives you two streams of logs (`server` in blue, `client` in green).

| Process | URL |
|---|---|
| React app (Vite) | http://localhost:5173 |
| Express API | http://localhost:5000 |
| Health check | http://localhost:5000/api/health |

The Vite dev server proxies `/api/*` requests to the Express server, so the React code can `fetch('/api/...')` without worrying about CORS in development.

### Run them separately

If you only want one side up:

```powershell
npm run dev --prefix server
npm run dev --prefix client
```

---

## Verifying it works

1. Run `npm run dev`.
2. Open http://localhost:5173 — you should see the HELPO landing page.
3. Hit http://localhost:5000/api/health — `db` will read `connected` if MongoDB is reachable, `disconnected` otherwise. The server intentionally keeps running even without a DB so you can verify the HTTP layer first.

---

## Useful URLs

| Path | What it is |
|---|---|
| `/` | Home — hero search routes to `/search` |
| `/search` | Unified search: kind tabs for Orders / Helpers / Seekers |
| `/orders` | Browse open orders |
| `/orders/new` | Post a help request (auth) |
| `/helpers` | Find helpers |
| `/messages` | Chat inbox (auth) |
| `/notifications` | Notification log (auth) |
| `/profile/edit` | Edit your profile (auth) |
| `/admin/login` | Admin login (separate from user login) |
| `/admin` | Admin dashboard (stats / settings / categories / skills / users / orders) |

---

## Project layout

```
helpo2026/
├── client/                 # React app (Vite)
│   ├── src/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── .env(.example)
├── server/                 # Express API
│   ├── src/
│   │   ├── config/db.js    # Mongo connection
│   │   ├── routes/         # HTTP routes
│   │   └── index.js        # Entry point
│   └── .env(.example)
├── package.json            # Root — runs both with `concurrently`
├── .gitignore
├── CLAUDE.md               # Guidance for AI assistants
└── README.md
```

---

## Production builds

```powershell
npm run build --prefix client     # outputs client/dist/
npm start --prefix server         # runs Express in production mode
```

You'll typically deploy `client/dist/` to a static host (Vercel, Netlify, Cloudflare Pages) and the Express server to a Node host (Render, Railway, Fly.io). Set `VITE_API_URL` at build time to your deployed API URL.

---

## Demo data (seeder)

To populate the database with a realistic dataset for demoing the prototype:

```powershell
npm run seed
```

This **wipes** every collection (users, orders, bids, reviews, notifications, chats, admins, settings, categories, skills) and re-seeds a curated dataset: 8 users, 14 orders covering every status, 22+ bids covering every status, 12+ reviews with mutual ratings, 8 notifications (4 unread for the demo user), 3 chat threads (one with an unread message), 9 categories, ~34 skills, the default Settings doc, and one admin account. All seeded users (and the admin) share the password `helpo1234`.

**Recommended demo login:** `demo@helpo.test` — this account has activity in every UI state (open orders with bids waiting for review, in-progress orders, a completed order ready to verify, accepted bids on others' orders, and a verified completed flow).

**Admin login:** `admin@helpo.test` / `helpo1234` (same password). The admin dashboard is at [http://localhost:5173/admin](http://localhost:5173/admin) — separate login, completely independent of the regular user session.

Re-run `npm run seed` any time to reset to a clean demo state.

## API endpoints

| Method | Path | Auth? | Purpose |
|---|---|---|---|
| GET | `/api/health` | no | Server + DB status |
| POST | `/api/auth/register` | no | Body: `{ email, password, name }` → `{ message, email }`. Sends a verification email; no JWT returned. |
| POST | `/api/auth/login` | no | Body: `{ email, password }` → `{ token, user }`. Returns 403 `{ code: 'email_not_verified' }` if unverified. |
| GET | `/api/auth/me` | yes | Current user (decoded from JWT) |
| POST | `/api/auth/verify-email` | no | Body: `{ token }` (from the email link) → `{ token, user }`. Auto-logs in on success. |
| POST | `/api/auth/resend-verification` | no | Body: `{ email }`. Re-issues a verification link. Always 200 (no account-existence leak). |
| POST | `/api/auth/forgot-password` | no | Body: `{ email }`. Emails a reset link. Always 200 (no account-existence leak). |
| POST | `/api/auth/reset-password` | no | Body: `{ token, password }` → `{ token, user }`. Auto-logs in on success. |
| POST | `/api/auth/google` | no | Body: `{ credential }` (Google ID token) → `{ token, user }`. Verifies via Google, auto-links by email, creates a new user if none. |
| GET | `/api/chat/threads` | yes | My chat inbox: list of threads with other party, last message, unread count. |
| GET | `/api/chat/unread` | yes | `{ unread, unreadThreads }` total for the navbar badge. |
| POST | `/api/chat/threads` | yes | Create-or-fetch a thread. Body: `{ orderId, helperId? }`. Only allowed once a bid exists. |
| GET | `/api/chat/threads/:id` | yes | Thread metadata (participants + order ref). Must be a participant. |
| GET | `/api/chat/threads/:id/messages` | yes | Paginated history. `?before=<msgId>&limit=50`. |
| POST | `/api/chat/threads/:id/messages` | yes | Send a message. Body: `{ text }`. Broadcasts via socket to both parties. |
| POST | `/api/chat/threads/:id/read` | yes | Mark this thread as read by me (zeroes my unread counter). |
| GET | `/api/categories` | no | Public list of approved + active categories. Used by OrderNew, the home-page slider, the HelpersBrowse filter, and the profile-edit multi-select. |
| POST | `/api/categories` | yes | Propose a new category. Body: `{ name }`. Creates a pending Category awaiting admin approval; returns it. |
| GET | `/api/categories/mine?slugs=a,b,c` | yes | Resolve a list of slugs to names (used by the profile-edit chip rendering). Pending categories are only returned to the user who proposed them. |
| GET | `/api/skills` | no | Public list of approved + active skills. Used by the profile-edit multi-select. |
| POST | `/api/skills` | yes | Propose a new skill. Body: `{ name }`. Creates a pending Skill awaiting admin approval. |
| GET | `/api/skills/mine?slugs=a,b,c` | yes | Resolve slugs to names. Pending skills are only returned to the proposer. |
| POST | `/api/admin/auth/login` | no | Admin login. Returns `{ token, admin }`. JWT carries `kind: 'admin'`. |
| GET | `/api/admin/auth/me` | admin | Current admin (decoded from admin JWT). |
| GET | `/api/admin/stats` | admin | Dashboard counts: users, orders by status, bids by status, reviews, chat, top categories. |
| GET | `/api/admin/settings` | admin | Platform settings (overrides env defaults). |
| PATCH | `/api/admin/settings` | admin | Update `platformFeePercent` and/or `minWithdrawalAmount`. |
| GET | `/api/admin/categories` | admin | All categories (including inactive). |
| POST | `/api/admin/categories` | admin | Create a category. Body: `{ slug, name, description?, iconName?, sortOrder?, active? }`. |
| PATCH | `/api/admin/categories/:id` | admin | Update a category (slug immutable). |
| DELETE | `/api/admin/categories/:id` | admin | Delete a category. Also `$pull`s the slug from every User's `categories` array. |
| POST | `/api/admin/categories/:id/approve` | admin | Approve a user-proposed (pending) category — flips `pending: false, active: true`. |
| GET | `/api/admin/skills` | admin | All skills (including pending). |
| POST | `/api/admin/skills` | admin | Create a skill. Body: `{ slug, name, description?, sortOrder?, active? }`. |
| PATCH | `/api/admin/skills/:id` | admin | Update a skill (slug immutable). |
| DELETE | `/api/admin/skills/:id` | admin | Delete a skill. Also `$pull`s the slug from every User's `skills` array. |
| POST | `/api/admin/skills/:id/approve` | admin | Approve a user-proposed (pending) skill. |
| GET | `/api/admin/users` | admin | List/search users. `?q=` filters by name/email. |
| GET | `/api/admin/orders` | admin | List/search orders. `?q=`, `?status=`. |
| POST | `/api/orders` | yes | Create an Order. Body: `{ title, description, category?, maxCommission }`. Holds `maxCommission` in escrow from your wallet — fails `402` if balance is too low. |
| GET | `/api/orders` | optional | Browse open Orders. Filters: `?q`, `?category`, `?location`, `?minPrice`, `?maxPrice`, `?sort=newest\|priceAsc\|priceDesc`. Excludes your own when signed in. |
| GET | `/api/orders/mine` | yes | Orders I posted, with bid counts |
| GET | `/api/orders/:id` | optional | Order detail. Bids visible only to the seeker (all) or the authenticated bidder (their own). |
| POST | `/api/orders/:id/submit` | yes | Assigned Helper submits work (`in_progress` → `completed`). Body: `{ text?, attachments? }`. (`/complete` is a no-body alias.) |
| POST | `/api/orders/:id/revision` | yes | Seeker requests changes (`completed` → `in_progress`). Body: `{ text?, attachments? }`. |
| POST | `/api/orders/:id/verify` | yes | Seeker marks work done (`completed` → `verified`); releases escrow to the Helper minus the platform fee |
| POST | `/api/orders/:id/cancel` | yes | Seeker cancels an `open` order; refunds the held budget; pending bids auto-rejected |
| POST | `/api/orders/:orderId/bids` | yes | Place a bid. Body: `{ amount, message? }` |
| GET | `/api/bids/mine` | yes | Bids I've placed |
| POST | `/api/bids/:id/accept` | yes | Seeker accepts a bid (atomic — see CLAUDE.md). Refunds the held budget − bid difference to the Seeker. |
| POST | `/api/bids/:id/reject` | yes | Seeker rejects one specific bid |
| POST | `/api/bids/:id/withdraw` | yes | Helper withdraws their own pending bid |
| GET | `/api/users/search` | no | Search users. Filters: `?q`, `?location`, `?skill`, `?category`, `?minRating`, `?role=helper\|seeker`, `?minHelpedDone`, `?minSoughtDone`, `?sort=topRated\|newest\|mostHelped\|mostPosted`. Response includes `helpedDone` and `soughtDone` counts per user. |
| GET | `/api/users/:id` | no | Public profile + computed stats (avgRating, reviewCount, helpedDone, soughtDone) |
| PATCH | `/api/users/me` | yes | Update own profile. Body: `{ name?, designation?, bio?, location?, avatarUrl?, coverUrl?, skills?, categories?, portfolio?, socials? }`. `skills` and `categories` are arrays of slugs (validated against the Skill / Category collections); `portfolio` is an array of image URLs capped at 24. |
| GET | `/api/users/:id/reviews` | no | Reviews left about this user |
| GET | `/api/users/:id/orders/done` | no | Verified/completed orders this user helped on |
| GET | `/api/users/:id/orders/received` | no | Orders posted by this user |
| GET | `/api/reviews/featured` | no | Recent 4★+ reviews for the home-page testimonials |
| POST | `/api/orders/:orderId/reviews` | yes | Leave a review on a verified order. Body: `{ rating, text }`. Server picks the reviewee. |
| GET | `/api/notifications` | yes | My notifications + `unreadCount`. `?limit=20`. |
| POST | `/api/notifications/:id/read` | yes | Mark one notification as read |
| POST | `/api/notifications/read-all` | yes | Mark all my notifications as read |
| POST | `/api/uploads` | yes | Upload an image (multipart, field name `file`). Returns `{ url }` like `/uploads/1715...png`. JPEG/PNG/WebP/GIF, max 5 MB. |
| POST | `/api/uploads/file` | yes | Upload a work-deliverable attachment (multipart, field `file`). Returns `{ url, name, size, mime }`. Images/PDF/Office/zip/text, max 25 MB. |
| GET | `/api/wallet` | yes | My wallet balance (cents) + the minimum-withdrawal amount. |
| GET | `/api/wallet/transactions` | yes | My ledger, paginated. `?page=1`. |
| POST | `/api/wallet/deposit` | yes | Add funds. Body: `{ amount, card:{ number, exp, cvc } }`. Simulated gateway. |
| POST | `/api/wallet/withdraw` | yes | Withdraw. Body: `{ amount, destination }`. Enforces the minimum. |
| GET | `/api/settings/public` | no | Public settings the money UI needs: `{ platformFeePercent, minWithdrawalAmount }`. |
| GET | `/api/fx/rates` | no | Live USD-base FX rates: `{ base:'USD', rates:{ USD, EUR, BDT } }`. |

Money is stored in a single base currency (**USD**, integer cents); EUR/BDT are display-only conversions. The payment gateway (`server/src/lib/gateway.js`) is a **simulation** — it validates cards (test card `4242 4242 4242 4242` succeeds, `4000 0000 0000 0002` declines) and moves no real money.

Authenticated requests must send `Authorization: Bearer <token>`. The React client stores the token in `localStorage` and attaches it automatically.

**Realtime**: Socket.IO is mounted on the same HTTP server (path `/socket.io/*`). The client opens a single connection on login (authenticated via the JWT in the handshake) and joins a personal `user:<id>` room. The chat REST routes emit `message:new` and `thread:read` events to that room when something changes, so every tab/device stays in sync. The Vite dev proxy forwards `/socket.io/*` (websocket + polling) to the API server.

## What's not built yet

Marketplace core + profiles + reviews + image uploads + email verification & password reset + Google sign-in + realtime chat + admin dashboard + **wallet/escrow + multi-currency** are in. Next features, roughly in order:

1. **Real payment provider** — the gateway is currently simulated (`server/src/lib/gateway.js`). Implement `charge`/`payout` against a real provider (and add webhook/async settlement if it isn't synchronous); the wallet/escrow core stays the same.
2. **Disputes & refunds** — no way to reverse a held/released escrow yet (orders can't be cancelled after acceptance).
3. **Apple Sign In** — needs an Apple Developer account ($99/yr). Button is in the UI but disabled until configured.
4. **Cloud object storage** — uploads currently go to the API server's local disk (`server/uploads/`). Fine on a VPS with persistent storage; switch to S3 / R2 / Cloudinary before deploying to ephemeral hosts (Render free tier, Railway, Fly).

> HELPO uses **one account, both roles**: a single user can post Orders as a Seeker and place Bids as a Helper. The User model has no `role` field by design.

See `CLAUDE.md` for invariants worth getting right early (especially around bid acceptance and the verification step).
