# TrustLedger – Role-based dashboards

TrustLedger is a Node.js + Express + PostgreSQL starter with English, dark-purple / warm-beige role dashboards.

## Requirements
- Node.js 20+
- PostgreSQL 14+

## Setup
1. Create a PostgreSQL database named `trustledger`.
2. Copy `.env.example` to `.env` and set the local database credentials.
3. Run `npm install`.
4. Run `npm run db:migrate`.
5. Run `npm run db:seed`.
6. Run `npm run dev` and open `http://localhost:3000`.

## Demo accounts (development only)
All seeded accounts use `ChangeMe123!`:
- `buyer.demo@trustledger.local`
- `seller.demo@trustledger.local`
- `admin.demo@trustledger.local`

Change these passwords and configure production secrets before deployment. Seeded transactions, orders and shipment events are clearly illustrative test records, not real payments or carrier updates.

## Dashboard data and permissions
- `GET /api/dashboard/overview`: returns role-scoped PostgreSQL data.
- Seller: `POST /api/dashboard/products`, `PATCH /api/dashboard/products/:id`, `PATCH /api/dashboard/orders/:id/status`.
- Buyer: `POST /api/dashboard/orders/:id/confirm-delivery`.
- Admin: `POST /api/dashboard/transactions/:id/review`.

Every dashboard API requires a valid server-side session. Seller and buyer records are scoped to the authenticated user; manual transaction review is restricted to admins. Admin review actions create verification history, notifications and audit records.

## Notes
- The dashboard is data-backed, but seeded demo records are not real-world transaction evidence.
- Payment verification is an administrative workflow; it does not independently confirm bank settlement. Integrate an authorized payment provider or bank feed before treating a payment as settled.
- Configure HTTPS, SMTP, production CORS origins, shared rate limiting and secure database credentials before deployment.
