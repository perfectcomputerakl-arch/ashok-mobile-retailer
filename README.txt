ASHOK MOBILE ADMIN PANEL FILES

Files:
- public/admin.html
- public/admin.js

Upload both files into the existing GitHub repository's public/ folder:
perfectcomputerakl-arch/ashok-mobile-retailer

Then allow Cloudflare Worker deployment to complete.

Open:
https://ashok-mobile-retailer.perfectcomputerakl.workers.dev/admin.html

This admin UI uses the API routes currently present in src/api.js:
- POST /api/auth/login
- GET /api/auth/me
- GET/POST /api/admin/retailers
- POST /api/admin/retailers/status
- GET /api/orders
- GET /api/offers
- POST /api/admin/offers
- POST /api/admin/inventory/csv

Important limitations:
- The current backend does NOT yet have create/edit endpoints for mobile models, combos, compatibility, or price slabs. Those screens are not included yet.
- Stock CSV requires existing combo SKUs.
- Browser pages cannot guarantee screenshot or screen-recording prevention.
- Test with a non-production account/data first. Keep admin credentials private.
