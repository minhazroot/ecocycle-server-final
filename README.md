# EcoCycle Server

Express 5 + JavaScript MVC, Mongoose, Better Auth with MongoDB adapter, JWT/JWKS, Zod, SSLCommerz, Cloudinary and Gemini.

## Local setup (Node.js 22+ recommended)

1. Merge these source files into your existing ecocycle-server repository. Keep .git and your original .env. Never commit .env.
2. Run npm ci.
3. Add the missing keys from .env.example into .env. Keep your MongoDB Atlas URI, rotate any exposed database password, and set a long random BETTER_AUTH_SECRET using:
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
4. Set ADMIN_EMAIL, ADMIN_PASSWORD (at least 8 characters), ADMIN_NAME and ADMIN_PHONE; choose your own unique demo credentials.
5. Run npm run seed once, then npm run dev. GET http://localhost:5000/api/health should report success.
6. Run npm test for basic calculation, quantity and status checks.

Use a MongoDB Atlas replica set (transactions are required for payment settlement and Better Auth).
The default database is ecocycleDB (the same default as push 01).
Set MONGODB_DB if using another database. Never use an existing unrelated production database.

## Authentication / deployment

Next.js proxies /api/* to Express, so browser auth uses the frontend origin.
Local BETTER_AUTH_URL and CLIENT_URL are http://localhost:3000; PUBLIC_BACKEND_URL is http://localhost:5000.
In production set BETTER_AUTH_URL and CLIENT_URL to the HTTPS frontend URL, PUBLIC_BACKEND_URL to the public Express URL, and the frontend API_SERVER_URL to that Express URL. Do not set BETTER_AUTH_URL to the backend URL with this proxy design.
Google OAuth authorized redirect URI: <BETTER_AUTH_URL>/api/auth/callback/google. Add the matching frontend origin in Google Cloud and configure both Google secrets.
JWTs are minted by Better Auth, verified with JOSE from JWKS, and role/account status is looked up from MongoDB for protected API requests.

## Gateway and AI

Set SSLCommerz sandbox store ID/password. Keep SSLCOMMERZ_SANDBOX=true for assignment testing.
Gateway callbacks target PUBLIC_BACKEND_URL/api/payments/callback/{success,fail,cancel,ipn}. The backend must be reachable over HTTPS for IPN (a test tunnel or deployed backend is required, not just localhost).
Payment records become PAID only after server verification of transaction ID, amount, currency and gateway status. The payment record and request update within a MongoDB transaction. Failed/cancelled attempts can be retried after the gateway reports the attempt as terminal; use Verify / retry payment in the customer's request details if still pending.
Cloudinary requires cloud name, API key and secret. Gemini needs GEMINI_API_KEY; set GEMINI_MODEL to an available model.
Do not put these credentials in frontend environment variables.

## Demo workflow

- Admin logs in with the seed account and creates active categories (with images, accepted examples and prices), an operator, service area and optional recycling center.
- Register a separate Customer account and submit a multi-category request.
- Admin assigns it. Operator schedules, enters actual weights, confirms the fee.
- Customer pays using SSLCommerz sandbox and verifies payment.
- Operator records balanced recyclable/non-recyclable quantities and completes. Check customer/admin dashboards, payment history and notifications.
- Test wrong-role/other-user access, duplicate callback, price changes after request, invalid quantities, cancel/reject, inactive categories.

## Verification status

Unit tests and JavaScript import/syntax checks are included. The standalone local MongoDB test environment could not start in the build host, so connected integration tests must be performed with the user's database. Real Google OAuth, gateway, Cloudinary and Gemini credentials are not supplied; these integrations need configuration and acceptance testing before claiming the assignment is ready for submission.

MVC paths: config/, models/, controllers/, routes/, middlewares/, services/, validations/, utils/, constants/, scripts/.
