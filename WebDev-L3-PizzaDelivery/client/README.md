# Pizza Delivery — Client

React + Vite + Tailwind CSS storefront and admin dashboard. The full project
documentation (setup, environment variables, API summary and limitations) is in
[`../README.md`](../README.md).

## Run

```powershell
npm install
npm run dev
```

Vite serves the app and proxies `/api` requests to `http://localhost:5000`, so start the
server first.

## Build and lint

```powershell
npm run build
npm run lint
```

## Main routes

- Customer: `/`, `/menu`, `/build`, `/cart`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/orders/my`
- Admin: `/admin/login`, `/admin/orders`, `/admin/inventory`

Authentication and cart state are provided by `src/context/AuthContext.jsx` and
`src/context/CartContext.jsx`. The Razorpay Checkout helper is in `src/utils/checkout.js`.
