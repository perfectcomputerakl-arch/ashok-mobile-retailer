# Ashok Mobile Retailer System — Original Build Starter

This is the initial production-codebase starter, not a finished deployed service.
Stack: Cloudflare Workers + D1 + static web frontend.

## Deploy outline
1. Upload this folder to a new GitHub repository.
2. Create a Cloudflare D1 database and put its ID in wrangler.toml.
3. Set secrets: AUTH_SECRET (long random secret), ADMIN_EMAIL, ADMIN_PASSWORD.
4. Run: npm install
5. Run: npx wrangler d1 execute ashoka-mobile-db --file=migrations/0001_init.sql --remote
6. Run: npm run deploy

## Included
- Login API with PBKDF2 password hashing and signed 8-hour tokens.
- Admin-created retailer accounts.
- Combo catalogue, compatible model mapping, quantity price slabs.
- Retailer order placement and stock decrement.
- Active offers API and retailer-specific visible watermark.
- CSV inventory import API.
- Responsive retailer web interface.

## Still required before client launch
- Populate verified product/stock/price/compatibility data.
- Build full admin UI for editing all product/order data.
- XLSX/PDF import parser and import validation (CSV endpoint only in this starter).
- Password reset, audit logs, rate limiting, backup/restore and security testing.
- Native Android wrapper for supported secure-screen protections. Web screenshot blocking is not reliable; watermark is a deterrent.
- Configure Cloudflare deployment and custom domain.
This code is an MVP starter and must be tested and security-reviewed before real retailer onboarding.
