# Pizza Delivery + Inventory Management

A full-stack pizza ordering application built for the OASIS INFOBYTE Web Development
Internship (Level 3). Customers can browse the menu, build a pizza, place orders and pay
online with Razorpay test mode or the development mock provider. Admins can manage inventory,
process orders, trigger refunds and receive low-stock email alerts.

## Features

### Customer
- Register / login with JWT stored in an httpOnly cookie.
- Browse signature pizzas and the build-your-own catalog (bases, sauces, cheeses, vegetables).
- Cart with localStorage persistence, quantity limits and ingredient stock checks.
- Place an order; prices and totals are always recalculated on the server.
- View order history with live status polling.
- Pay online with Razorpay Checkout (test mode) or the development mock provider.
- Cancel a placed order before payment (ingredient stock is restored).

### Admin
- Separate admin login (admin role enforced on every admin API call).
- Inventory list/filter, create items, edit price/stock/threshold, quick stock adjustments.
- Low-stock highlighting plus scheduled email alerts (node-cron in development, external cron in production).
- Order list with status filter and pagination.
- Status transitions: `placed → preparing → out-for-delivery → delivered`.
- Cancel unpaid orders (ingredient stock restored exactly once).
- Refund and cancel paid orders through Razorpay.

## Tech stack

| Layer     | Tools |
|-----------|-------|
| Frontend  | React 19, Vite, React Router, Tailwind CSS v4, Axios |
| Backend   | Node.js, Express 5, MongoDB Atlas, Mongoose, ES Modules |
| Auth      | JWT (httpOnly cookie), bcryptjs, role-based authorization |
| Payments  | Razorpay test mode + development mock provider (server-side verification) |
| Email     | Resend HTTPS API (recommended) or Nodemailer SMTP; Ethereal in development |
| Scheduling| In-process node-cron in development; protected external-cron endpoint in production |

## Project structure

```
WebDev-L3-PizzaDelivery/
├─ client/            React storefront + admin dashboard
│  └─ src/
│     ├─ api/         Axios instance (baseURL /api)
│     ├─ components/  Header, Footer, guards
│     ├─ context/     AuthContext, CartContext
│     ├─ layout/      Customer and admin layouts
│     ├─ pages/       Home, Menu, Cart, Orders, admin pages
│     └─ utils/       Razorpay checkout helper
├─ server/            Express REST API
│  ├─ Models/         User, Pizza, InventoryItem, Order
│  ├─ routes/         auth, catalog, orders, admin orders/inventory
│  ├─ Services/       email, Razorpay
│  ├─ jobs/           low-stock alert cron job
│  ├─ scripts/        seed, seed admin, force low-stock check
│  ├─ middleware/     requireAuth, requireAdmin, requireCustomer
│  ├─ config/         MongoDB connection
│  └─ utils/          slug + token helpers
└─ README.md
```

## Prerequisites

- Node.js 20.19+ or 22.12+ (Vite 8 requirement; Node 24 recommended)
- A MongoDB replica set (MongoDB Atlas M0 works; standalone `mongod` does not because
  orders use transactions)
- Optional for online payments: Razorpay test keys (`rzp_test_...`)
- Optional for real email delivery: Resend API key (recommended on Render Free) or SMTP
  credentials; otherwise development uses Ethereal

## Setup

### 1. Server

```powershell
cd server
npm install
```

Create `server/.env` from the template at `OIBSIP/.env.example` and fill in at least:

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/pizza_delivery
JWT_SECRET=<long-random-string>
PORT=5000
NODE_ENV=development
```

Optional but recommended:

```env
CLIENT_URL=http://localhost:5173

RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...

RESEND_API_KEY=<resend-api-key>
FROM_EMAIL=no-reply@your-verified-domain.com

ADMIN_NAME=Pizza Admin
ADMIN_EMAIL=admin@pizzadelivery.dev
ADMIN_PASSWORD=<strong-password>

LOW_STOCK_EMAIL=owner@example.com
LOW_STOCK_CRON=0 * * * *
LOW_STOCK_ALERTS=true
LOW_STOCK_CRON_SECRET=<long-random-secret>
```

Seed the catalog/inventory and the admin account:

```powershell
npm run seed        # idempotent: inserts missing items, preserves edits
npm run seed:admin  # creates the admin from ADMIN_* (never resets an existing password)
```

Start the API:

```powershell
npm run dev         # http://localhost:5000 (auto-restart)
# or
npm start
```

Force a low-stock check (prints the result; sends via Ethereal in dev):

```powershell
npm run check:stock
```

### 2. Client

```powershell
cd client
npm install
npm run dev         # Vite dev server, /api is proxied to http://localhost:5000
```

Build and lint:

```powershell
npm run build
npm run lint
```

## Deployment

### Frontend: Vercel

- Root directory: `client`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `BACKEND_URL=https://<your-render-service>.onrender.com`
  (no trailing slash)
- `client/vercel.json` proxies `/api/*` to the Render backend and serves the SPA fallback.

### Backend: Render

- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Required environment:
  - `NODE_ENV=production`
  - `MONGODB_URI`
  - `JWT_SECRET`
  - `CLIENT_URL=https://<your-vercel-app>.vercel.app`
  - `RESEND_API_KEY` and a verified `FROM_EMAIL`
  - `LOW_STOCK_EMAIL`
  - `LOW_STOCK_CRON_SECRET`
- Do not use `PAYMENT_PROVIDER=mock` in production. Add Razorpay test keys or leave
  payments disabled.
- Render Free blocks outbound SMTP ports; use Resend or another HTTPS email API.
- The in-process low-stock cron is disabled in production.

### Low-stock scheduler

Call the protected endpoint hourly from an external scheduler:

```http
POST https://<your-render-service>.onrender.com/api/internal/check-low-stock
x-cron-secret: <LOW_STOCK_CRON_SECRET>
```

The endpoint reuses the existing low-stock check and stores the last alert signature in
MongoDB, so unchanged low stock is not emailed again within the 6-hour repeat window.

## Routes

### Customer
| Route | Description |
|-------|-------------|
| `/` | Home / hero + featured pizzas |
| `/menu` | Signature pizzas with Veg/Non-Veg filtering |
| `/build` | Four-step custom pizza builder (base, sauce, cheese, vegetables) |
| `/cart` | Cart, totals and order placement (login required) |
| `/login`, `/register` | Customer auth |
| `/forgot-password`, `/reset-password` | Password reset flow |
| `/verify-email` | Email verification landing page |
| `/orders/my` | Order history, live status, Pay Now |

### Admin
| Route | Description |
|-------|-------------|
| `/admin/login` | Admin login |
| `/admin/orders` | Order list, status filter, pagination, transitions/refunds |
| `/admin/inventory` | Inventory list/filter, create, edit, stock adjustments |

`/admin` redirects to `/admin/orders`. Admin routes are guarded by role; non-admins are
sent to `/admin/login?denied=1`.

## API summary

All routes are prefixed with `/api`.

### Auth
- `POST /auth/register` — create a customer; returns `emailSent` and still succeeds if email delivery fails
- `POST /auth/resend-verification` — resend the verification email for an unverified account
- `POST /auth/login` — customer login (sets `token` cookie)
- `POST /auth/admin/login` — admin login (sets `token` cookie)
- `GET /auth/me` — current user (auth required)
- `POST /auth/logout` — clear cookie
- `GET /auth/verify-email/:token`
- `POST /auth/forgot-password`
- `POST /auth/reset-password/:token`

Registration failures use `{ error, code, fields? }` with safe messages for validation, duplicate
email, resend cooldown, unavailable database, and unexpected server errors.

### Catalog (public)
- `GET /catalog` — `{ bases, sauces, cheeses, vegetables, pizzas }`

### Customer orders (customer role)
- `POST /orders` — body `{ items: [{ itemType: "pizza"|"ingredient", itemId, quantity }] }`
- `GET /orders/my` — own orders, newest first
- `POST /orders/:id/cancel` — cancel a `placed` unpaid order and restore ingredient stock
- `POST /orders/:id/payment` — create/reuse a provider payment, returns checkout info
- `POST /orders/:id/payment/verify` — verify the provider callback and mark paid
- `POST /orders/:id/payment/mock/simulate` — development-only signed mock callback

### Admin inventory (admin role)
- `GET /admin/inventory?category=base|sauce|cheese|vegetable`
- `POST /admin/inventory`
- `PATCH|PUT /admin/inventory/:id`
- `PATCH /admin/inventory/:id/stock` — `{ "delta": 5 }` (never below zero)

### Admin orders (admin role)
- `GET /admin/orders?status=placed&page=1&limit=20`
- `PATCH /admin/orders/:id/status` �?" `{ "status": "preparing" }`
- `POST /admin/orders/:id/refund` �?" full refund + cancellation for paid orders (Razorpay or dev mock)

### Internal
- `POST /internal/check-low-stock` �?" requires `LOW_STOCK_CRON_SECRET`; runs the low-stock check

## Business rules and safety

- Prices and totals are computed from the database; client-sent prices are ignored.
- Ingredient stock is validated and deducted inside a MongoDB transaction with conditional
  updates, so concurrent orders cannot oversell.
- Pizzas are menu items without stock; ingredients are stock-tracked.
- Customers can cancel their own `placed` unpaid orders; admin cancellation is also supported.
  Cancelling restores ingredient stock exactly once and is rejected after preparation starts.
- Paid orders cannot be cancelled directly; use refund & cancel.
- Razorpay signatures are verified server-side, and payment amount/order/currency are
  checked against the stored order before marking it paid.
- Passwords are bcrypt-hashed; password and token fields are excluded from API responses.
- Admin API routes require an admin JWT; customer routes require a customer JWT.

## Known limitations

- Razorpay works in test mode only; set real `rzp_test_` keys in `server/.env`. Without keys,
  Razorpay payment endpoints return `503`. A development-only mock provider is available with
  `PAYMENT_PROVIDER=mock`; it stores transaction state in memory and is disabled in production.
- Low-stock emails require a recipient (`LOW_STOCK_EMAIL` or `ADMIN_EMAIL`) and a working
  email provider (Resend or SMTP). Render Free cannot use SMTP; use Resend.
- Production low-stock checks require an external scheduler calling
  `POST /api/internal/check-low-stock` with `LOW_STOCK_CRON_SECRET`.
- No payment webhook; payment success is recorded by the client-facing verify endpoint.
- No order status history/audit log.
- Predefined pizzas have no recipe/BOM, so ordering a pizza does not deduct ingredients.
- Orders require a MongoDB replica set because of transactions.
- Development settings (Atlas network access, JWT secret, admin password) must be hardened
  before deployment.

## Documentation

A detailed progress checkpoint and architecture notes live in `E:\Pizza_delivery\AGENTS.md`.
