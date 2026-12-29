# TrustLedger Starter

## Requirements
- Node.js 20+
- PostgreSQL 14+

## Setup
1. Copy `.env.example` to `.env` and configure PostgreSQL credentials.
2. Create a PostgreSQL database named `trustledger`.
3. Run `npm install`.
4. Run `npm run db:migrate`.
5. Run `npm run db:seed` (development sample accounts only).
6. Run `npm run dev` and open http://localhost:3000.

## Demo accounts (development only)
- buyer.demo@trustledger.local
- seller.demo@trustledger.local
- admin.demo@trustledger.local

Password for all seeded demo accounts: `ChangeMe123!`. Change or remove these accounts before any deployment.

## Authentication endpoints
- POST `/api/auth/register` (buyer/seller only)
- POST `/api/auth/login`
- POST `/api/auth/logout`
- GET `/api/auth/me`
- POST `/api/auth/forgot-password`
- POST `/api/auth/reset-password`
- GET `/api/dashboard/buyer` (buyer only)
- GET `/api/dashboard/seller` (seller only)
- GET `/api/dashboard/admin` (admin only)

Password reset email delivery requires SMTP settings. In development without SMTP, the reset link is printed to the server console. Do not use that mode in production.

## UI theme
The frontend uses an English-language interface with a deep-purple, warm-beige and cream visual theme. Buyer, Seller and Admin workspace content is personalized in the browser after the authenticated `/api/auth/me` response.
