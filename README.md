# ElectroManage – Electrical Shop Management System

**ElectroManage** is a full-stack MERN (MongoDB, Express.js, React, Node.js) web application designed for an electrical retail shop owner to replace traditional paper notebooks with a secure, responsive, GST-compliant shop management system.

---

## Key Features

- **Owner-Only Secure Authentication**: HttpOnly JWT cookies, `bcryptjs` password hashing, rate-limited login, no public registration, and protected frontend/backend routes.
- **Live Business Dashboard**: Real-time metrics from MongoDB (today's sales, cash/UPI collections, credit sales, customer Udhaar, low/out-of-stock counts, monthly sales vs. collections chart, payment mix chart, top-selling products).
- **POS Billing & GST Invoicing**:
  - Multi-rate product GST (`0%`, `5%`, `12%`, `18%`, `28%`), CGST+SGST (intra-state) vs. IGST (inter-state), GST-exclusive or GST-inclusive pricing.
  - Decimal quantity support (`Meter`, `Roll`, `Kg`, `Piece`, `Box`, `Packet`).
  - Cash, UPI, Udhaar (Credit), Split/Partial payments, and Customer Advance adjustment.
  - Downloadable GST Tax Invoice PDFs (via PDFKit) and printable views.
- **Customer Management & Udhaar Ledger**: Opening balances, chronological Debit/Credit ledger with running balance, invoice-wise dues, advance credits, and FIFO/manual multi-invoice payment allocation with idempotency protection.
- **Inventory, Suppliers & Purchases**: Atomic stock updates, supplier payables, purchase bills, manual stock adjustments, full stock movement audit trail, and Returns & Exchanges linked to original invoices.
- **Expenses, Reports & Settings**: Operating expense tracking, 14 business reports (daily/weekly/monthly/yearly sales, product/customer sales, Udhaar, collections, stock valuation, profit estimation distinguishing revenue vs. collections) with CSV & PDF export, and configurable Shop Settings.

---

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts
- **Backend**: Node.js, Express.js, Mongoose (MongoDB Atlas), JWT (`HttpOnly` cookies), `bcryptjs`, Zod, Helmet, CORS, `express-rate-limit`, Multer, PDFKit
- **Testing**: Vitest, Supertest, `mongodb-memory-server` (Replica Set for real transaction tests)

---

## Project Folder Structure

```text
Electrical shop/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── vitest.config.js
│   ├── uploads/
│   ├── tests/
│   │   ├── gstCalculator.test.js
│   │   └── businessFlows.test.js
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── config/       (env.js, db.js)
│       ├── models/       (16 Mongoose schemas)
│       ├── controllers/
│       ├── services/
│       ├── routes/
│       ├── middleware/
│       ├── validators/
│       ├── scripts/      (seedOwner.js)
│       └── utils/        (ApiError, asyncHandler, money, gstCalculator, sequenceGenerator, pdfGenerator, auditLogger)
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        ├── api/axios.js
        ├── context/      (AuthContext.jsx, ToastContext.jsx)
        ├── components/   (layout/, common/)
        ├── pages/        (22 complete pages)
        └── utils/formatters.js
```

---

## Setup & Installation

### 1. MongoDB Atlas Configuration
1. Create a free or dedicated cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and whitelist your server/local IP address under **Network Access**.
3. Copy your connection string (`mongodb+srv://...`).

### 2. Backend Setup
```powershell
cd "d:\Electrical shop\backend"
npm install
copy .env.example .env
```
Edit `backend/.env` and set real values:
- `PORT=5001`
- `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/electromanage?retryWrites=true&w=majority`
- `JWT_SECRET=<strong-random-string-at-least-32-chars>`
- `CLIENT_URL=http://localhost:5173`
- `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PASSWORD` (used only by the seed script)

Create the first shop owner account, default Shop Settings, and starter electrical categories:
```powershell
npm run seed:owner
```
Start the backend API (with MongoDB Atlas `.env`):
```powershell
npm run dev
```

Or run a zero-config local preview (starts a local persistent MongoDB replica set and auto-seeds `owner@electromanage.local` / `Owner@12345`):
```powershell
npm run dev:local
```

### 3. Frontend Setup
```powershell
cd "d:\Electrical shop\frontend"
npm install
copy .env.example .env
npm run dev
```
Open `http://localhost:5173` and sign in using the owner email and password you configured in `backend/.env`.

---

## Running Automated Tests

The backend test suite uses `vitest`, `supertest`, and `mongodb-memory-server` (single-node replica set for real MongoDB transaction testing):

```powershell
cd "d:\Electrical shop\backend"
npm test
```

Verify the frontend production bundle:
```powershell
cd "d:\Electrical shop\frontend"
npm run build
```

---

## Deployment & Mobile Phone Access

- **Backend**: Deploy `backend/` to Render (using [render.yaml](file:///d:/Electrical%20shop/render.yaml)), Railway, or a VPS running Node 20+. Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_URL=https://your-frontend-domain.com`. Cookies automatically switch to `Secure` + `SameSite=None` in production for cross-origin HTTPS deployments.
- **Frontend (PWA Ready)**: Build `frontend/` with `npm run build` (`dist/`) and deploy to Vercel (SPA fallback included in [vercel.json](file:///d:/Electrical%20shop/frontend/vercel.json)), Netlify, or Cloudflare Pages with `VITE_API_BASE_URL=https://your-api-domain.com/api`.
- **Install on Phone**: Open the app URL in Chrome (Android) or Safari (iPhone) and tap **Install App / Add to Home Screen** (PWA manifest & icons included in `frontend/public/`).
- **Local Shop Wi-Fi**: `npm run dev` runs Vite with `--host` so any phone on the same Wi-Fi can open `http://<your-PC-IP>:5173`.
