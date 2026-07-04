<div align="center">

# HELPO

### A peer-to-peer help marketplace — built full-stack, solo, from scratch.

[![MERN Stack](https://img.shields.io/badge/Stack-MERN-47a248?style=flat-square&logo=mongodb&logoColor=white)](.)
[![React](https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react&logoColor=black)](.)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=nodedotjs&logoColor=white)](.)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime-010101?style=flat-square&logo=socketdotio&logoColor=white)](.)
[![MongoDB](https://img.shields.io/badge/MongoDB-Transactions-47a248?style=flat-square&logo=mongodb&logoColor=white)](.)
[![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](.)

</div>

---

HELPO connects people who need help (**Seekers**) with people who can provide it (**Helpers**). Seekers post orders with a max budget — budget is held in escrow the moment they post. Helpers browse and bid. Seeker accepts a bid, work happens, payment releases only after the Seeker signs off. The platform takes a 10% fee. One account, both roles.

The engineering here isn't toy-level: bid acceptance is an **atomic MongoDB transaction** that simultaneously accepts one bid, rejects all siblings, transitions the order, and refunds the unused escrow — all or nothing. Real-time chat runs on Socket.IO. The wallet is a double-entry ledger in integer USD cents. The admin dashboard controls platform fee and withdrawal thresholds at runtime, no redeploy.

---

## Features

### Core Marketplace
- **Post an Order** — describe what you need, set a max budget. Budget is held in escrow immediately (requires balance ≥ budget; throws `402` otherwise).
- **Bid on Orders** — Helpers browse open orders, place bids with a commission amount. A fee-breakdown component shows you what you'd actually receive after the 10% cut.
- **Atomic bid acceptance** — accepting a bid runs a single MongoDB transaction: accepted bid → `accepted`, all sibling bids → `rejected`, order → `in_progress`, unused escrow → refunded to Seeker. Partial failure rolls back everything.
- **Work submission & revisions** — Helper submits delivery with notes + file attachments. Seeker can request revisions (bounces back to Helper) any number of times before releasing payment.
- **Escrow release** — payment releases to Helper only when Seeker explicitly verifies. Platform fee deducted at release, not before.
- **Order cancellation** — Seeker can cancel an open order at any time; held budget is refunded in full.

### Auth
- Email/password registration with **email verification** (token hashed server-side; raw token in link)
- **Google OAuth** sign-in (auto-create or email-link existing account)
- Password reset via email (1-hour expiry token)
- JWT stored in `localStorage`; attached to every API call by the client wrapper
- Separate **admin auth** with its own JWT claim (`kind: 'admin'`) and `localStorage` key — admin + user sessions can coexist in the same browser

### Wallet & Payments
- Each user has a **wallet** (integer USD cents) and an **immutable ledger** (every debit/credit written as a `WalletTransaction` row — `deposit`, `withdrawal`, `escrow_hold`, `escrow_release`, `platform_fee`, `refund`)
- Deposit via simulated payment gateway (Luhn-validated card, test numbers, no real money, no keys needed)
- Withdraw balance subject to admin-configured minimum
- Multi-currency **display** (USD / EUR / BDT) over a USD base via live FX rates — balances are always stored in USD cents, never in a foreign currency
- `server/src/lib/wallet.js` is the **only place that mutates balances** — all escrow operations (`holdEscrow`, `releaseEscrow`, `credit`, `debit`) live here and pass a Mongo session so they participate in the caller's transaction

### Real-Time Chat
- Buyers and sellers can message each other from the Order detail page
- Socket.IO server with JWT auth on the handshake; each user joins room `user:<userId>`
- Chat inbox with unread badges, message previews, time-ago labels
- Speech-bubble UI (mine right / theirs left), date dividers, Enter-to-send
- Auto-marks-read on thread open; `ChatBell` in navbar shows unread count

### Profiles & Reviews
- Full profile pages: avatar, cover photo, bio, designation, location, skills chips, portfolio gallery (lightbox), social links
- Review system: 1–5 stars + text, one review per party per order, available only after Seeker verifies
- Public profile stats: average rating, reviews count, orders helped, orders posted
- User-proposed categories/skills — submitted pending, activated by admin

### Search & Browse
- Unified `/search` page: tabs for Orders / Helpers / Seekers, URL-driven (shareable links)
- Order filters: keyword, category, location, min/max budget, status, sort
- Helper/Seeker filters: keyword, skill, category, location, min rating, min orders, sort
- All browse/search endpoints are **public** — no login required to look

### Admin Dashboard
- Separate login, dark sidebar shell, independent auth context
- Platform-wide settings: fee percentage, minimum withdrawal (changed at runtime, stored in DB)
- Category & Skill management: create, edit, delete, approve user-proposed entries
- User and order list views with stats
- Seeded demo admin: `admin@helpo.test` / `helpo1234`

### Notifications
- In-app notification bell with unread count + dropdown (last 15)
- Full `/notifications` page with All / Unread tabs, time-grouped sections
- Triggered after every meaningful state change: bid placed/accepted/rejected, work submitted, revision requested, payment released, review received
- Polled every 30s + on window focus (no push in v1)

---

## Architecture

```
helpo2026/
├── client/               # React 18 + Vite (port 5173 in dev)
│   └── src/
│       ├── admin/        # Admin auth context + shell
│       ├── api/          # Fetch wrapper (attaches JWT, normalises errors)
│       ├── auth/         # AuthContext (login / register / logout / refresh)
│       ├── components/   # Stars, BidBreakdown, SubmissionTimeline, ...
│       ├── context/      # CurrencyContext (FX rates + <Money> component)
│       ├── hooks/        # useChatSocket, useUnreadCount, ...
│       ├── lib/          # money.js, socket.js (lazy singleton)
│       └── pages/        # Page components (React Router)
│           └── admin/    # Admin dashboard pages
└── server/               # Express + Mongoose (port 5000)
    └── src/
        ├── config/       # db.js (MongoDB connection)
        ├── lib/          # wallet.js, notifications.js, socket, mailer, fx, gateway
        ├── middleware/   # requireAuth, optionalAuth, requireAdmin, upload
        ├── models/       # Mongoose schemas (User, Order, Bid, Review, Wallet, ...)
        └── routes/       # Express routers (auth, orders, bids, users, chat, wallet, admin, ...)
```

**Data flow at a glance:**

- Vite proxies `/api/*`, `/uploads/*`, `/socket.io/*` to Express in dev — no CORS friction
- Client fetch wrapper reads `localStorage('helpo.token')` and attaches `Authorization: Bearer` to every request
- `requireAuth` middleware decodes the JWT and sets `req.userId` — no DB hit unless the route needs the user document
- Mutations (order creation, bid acceptance, escrow release) open a `mongoose.startSession()` and wrap the critical operations in `session.withTransaction()` — if Mongo aborts, the HTTP response returns an error and nothing persists

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router, Vite, Bootstrap 5.3, Bootstrap Icons |
| Backend | Node.js, Express.js |
| Database | MongoDB (Mongoose ODM) with multi-document transactions |
| Realtime | Socket.IO (server + client) |
| Auth | JWT (`jsonwebtoken`), bcrypt, Google OAuth (`google-auth-library`) |
| Email | Nodemailer (SMTP / console fallback in dev) |
| Payments | Simulated gateway (Luhn validation, test card numbers) |
| FX | Live rates from open.er-api.com, 1h cache, hard-coded fallback |
| File uploads | Multer → local disk (`server/uploads/`) |
| Dev tooling | `concurrently` (both servers from one terminal), Vite HMR |

---

## The Escrow Lifecycle

This is the most important piece of engineering in the codebase.

```
1. Seeker posts Order  →  holdEscrow(seeker, maxCommission)
   Order.escrowStatus = 'held'
   Seeker wallet debited immediately (402 if balance insufficient)

2. Seeker accepts a Bid  →  atomic transaction (bids.js POST /api/bids/:id/accept)
   ┌── bid.status        = 'accepted'
   ├── all sibling bids  = 'rejected'
   ├── order.status      = 'in_progress'
   ├── order.escrowCents reduced to agreedCommission
   └── credit(seeker, maxCommission − agreedCommission)   ← refund of unused budget
   (rolls back entirely if any step fails)

3. Helper submits work  →  order.status = 'completed'
   Seeker can request revisions  →  order.status = 'in_progress'  (repeat as needed)

4. Seeker verifies  →  releaseEscrow(helper, agreedCommission, feePercent)
   ┌── credit(helper, agreedCommission − platformFee)
   └── platform_fee ledger row booked (userId: null)
   Order.escrowStatus = 'released'

5. Cancel (open orders only)  →  credit(seeker, heldAmount)
   Order.escrowStatus = 'refunded'
```

All mutations in steps 2, 4, and 5 run inside `mongoose.startSession()` + `withTransaction()`. The wallet module (`server/src/lib/wallet.js`) receives the session and writes both the balance update and the ledger row in the same transaction — impossible to have one without the other.

---

## Quick Start

### Prerequisites
- Node.js 18+
- MongoDB (local install or a free Atlas cluster)

### 1. Install

```bash
# from the repo root
npm run install:all
```

Or individually:
```bash
npm install
npm install --prefix server
npm install --prefix client
```

### 2. Configure

Copy both env examples and fill in the values:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

**`server/.env` (minimum for local dev):**
```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/helpo
JWT_SECRET=<any long random string>
# SMTP_HOST — leave blank to print emails to console instead
GOOGLE_CLIENT_ID=<from Google Cloud Console, optional>
```

**`client/.env`:**
```env
VITE_API_URL=http://localhost:5000
VITE_GOOGLE_CLIENT_ID=<same as server, optional>
```

### 3. Seed demo data (optional but recommended)

```bash
npm run seed --prefix server
```

Creates 8 users, 14 orders across all statuses, 22 bids, reviews, wallets with starting balances, and an admin account.

**Demo credentials:**
| Account | Email | Password |
|---|---|---|
| Regular user | `demo@helpo.test` | `helpo1234` |
| Admin | `admin@helpo.test` | `helpo1234` |

**Test card (deposit):** `4242 4242 4242 4242` — any future expiry, any CVV
**Decline card:** `4000 0000 0000 0002`

### 4. Run

```bash
# both servers (from repo root)
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:5000
- Admin: http://localhost:5173/admin

---

## API Overview

All endpoints are prefixed `/api`. Auth endpoints return `{ token, user }`. Protected routes require `Authorization: Bearer <token>`.

### Auth
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | — | Register; sends verification email |
| POST | `/auth/login` | — | Login; returns JWT |
| POST | `/auth/google` | — | Google OAuth sign-in |
| POST | `/auth/verify-email` | — | Verify email token |
| POST | `/auth/forgot-password` | — | Send reset link |
| POST | `/auth/reset-password` | — | Set new password |
| GET | `/auth/me` | ✓ | Current user from token |

### Orders & Bids
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/orders` | optional | Browse open orders (filterable) |
| POST | `/orders` | ✓ | Post order; holds budget in escrow |
| GET | `/orders/mine` | ✓ | Seeker's own orders |
| GET | `/orders/:id` | optional | Order detail + bids + timeline |
| POST | `/orders/:orderId/bids` | ✓ | Place a bid |
| POST | `/bids/:id/accept` | ✓ | Accept bid (atomic transaction) |
| POST | `/orders/:id/submit` | ✓ | Helper submits work |
| POST | `/orders/:id/revision` | ✓ | Seeker requests revision |
| POST | `/orders/:id/verify` | ✓ | Seeker releases payment |
| POST | `/orders/:id/cancel` | ✓ | Cancel open order; refunds escrow |

### Users & Search
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/users/search` | optional | Search helpers/seekers |
| GET | `/users/nearby` | optional | Helpers within a radius of lat/lng (map search) |
| GET | `/users/:id` | optional | Public profile + stats |
| PATCH | `/users/me` | ✓ | Update profile (incl. `lat`/`lng` location) |
| GET | `/users/:id/reviews` | optional | Reviews about this user |

### Geocoding (map)
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/geo/search?q=` | public | Place name → candidate coordinates (OpenStreetMap Nominatim) |
| GET | `/geo/reverse?lat=&lng=` | public | Coordinates → place label |

### Chat
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/chat/threads` | ✓ | Inbox |
| POST | `/chat/threads` | ✓ | Open/fetch thread for an order |
| GET | `/chat/threads/:id/messages` | ✓ | Message history (paginated) |
| POST | `/chat/threads/:id/messages` | ✓ | Send message (broadcasts via Socket.IO) |

### Wallet
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/wallet` | ✓ | Balance + min withdrawal |
| GET | `/wallet/transactions` | ✓ | Ledger history |
| POST | `/wallet/deposit` | ✓ | Add funds (card) |
| POST | `/wallet/withdraw` | ✓ | Withdraw balance |

### Admin (separate token)
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/admin/auth/login` | — | Admin login |
| GET | `/admin/stats` | admin | Platform-wide counts |
| GET/PATCH | `/admin/settings` | admin | Platform fee %, min withdrawal |
| GET/POST/PATCH/DELETE | `/admin/categories` | admin | Category management |
| POST | `/admin/categories/:id/approve` | admin | Approve user-proposed category |
| GET | `/admin/users` | admin | User list |
| GET | `/admin/orders` | admin | Order list |

---

## Deployment Notes

**Frontend** — build to static files and deploy to Vercel, Netlify, or Cloudflare Pages:
```bash
npm run build --prefix client   # outputs to client/dist/
```
Set `VITE_API_URL` to your deployed API URL at build time.

**Backend** — deploy to Render, Railway, Fly.io, or a Linux VPS:
```bash
npm start --prefix server
```

> **File uploads:** currently stored on local disk (`server/uploads/`). This breaks on ephemeral hosts (Render free tier, Railway, Fly). Before deploying there, swap `server/src/middleware/upload.js` to write to S3 or R2 — the rest of the code uses the returned URL and doesn't care where it points.

> **MongoDB Atlas:** the DNS workaround in `server/src/index.js` (`dns.setServers(['8.8.8.8','1.1.1.1'])`) is load-bearing for Atlas SRV URIs on some networks. Don't remove it.

---

## Roadmap

- [ ] Real payment gateway integration (implement `charge`/`payout` in `lib/gateway.js`)
- [ ] Dispute & refund flow (no cancellation path after acceptance in v1)
- [ ] Cloud file storage (S3/R2) to replace local disk uploads
- [ ] ESLint + unit tests (wallet and escrow logic especially deserves coverage)
- [ ] Typing indicators and read receipts in chat
- [ ] Push notifications (WebSockets or service worker)

---

## Built By

**Earshadul Bari Siddique (Farabi)**
Full-Stack Engineer · AI Application Builder · Dhaka, Bangladesh

[![Portfolio](https://img.shields.io/badge/Portfolio-farabisiddique.com-00d4ff?style=flat-square)](https://farabisiddique.com)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-farabisiddique-0077b5?style=flat-square&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/farabisiddique/)
[![GitHub](https://img.shields.io/badge/GitHub-farabisiddique-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/farabisiddique)
