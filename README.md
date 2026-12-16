# the-achievers-backend

The Achievers Backend API, built with Express, TypeScript, and Prisma.

## Jira ticket to pull request

The portable [`ticket` skill](./.github/skills/ticket/SKILL.md) drafts a branch
name, commit message, and copy-ready PR description with these sections:
Requirement, Why, Changes, Testing, and Risks / reviewer focus.

In VS Code Copilot Chat, type `/ticket` and select the skill, then paste the
Jira URL, title, acceptance criteria, and any implementation or test results:

```text
/ticket <Jira ticket URL>
ACAD-142: Validate task titles before saving
Titles must be 1-100 characters after trimming.
Invalid input returns 400 and saves nothing; valid input returns 201.
Implementation: <what actually changed, or "not implemented yet">
Testing: <actual commands and results, or "not run">
```

For this example, the suggested names would be:

```text
Branch: feature/ACAD-142-task-title-validation
Commit: ACAD-142 Validate task titles before saving
```

Jira access is not required: paste the ticket details if no Jira integration
is available. The skill does not implement changes, run tests, create branches,
or open PRs. It labels planned work and unverified tests honestly.

### Use in the frontend repository

Copy the entire [ticket skill folder](./.github/skills/ticket/) into
`.github/skills/ticket/` at the frontend repository root. From this backend
repository, replace `/path/to/frontend` with the actual frontend path:

```sh
mkdir -p /path/to/frontend/.github/skills/ticket
cp .github/skills/ticket/SKILL.md /path/to/frontend/.github/skills/ticket/SKILL.md
```

Open the frontend repository in VS Code and invoke `/ticket` there. The skill
uses that repository's context and test scripts, with no backend-specific
dependencies. If it does not appear immediately, run **Developer: Reload
Window** from the Command Palette, then type `/ticket` again.

## User registration

`POST /api/register` accepts a JSON body containing `name`, `email`, and
`password`:

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "a-long-example-password"
}
```

Passwords must be 12 to 128 characters. Email addresses are normalized to
lowercase, and passwords are stored as Argon2id hashes. A successful request
returns `201` with the user's email, name, and creation time; the password hash
is never returned. Invalid input returns `400`; an email already in use returns
`409`.

The endpoint is organized into controller, service, repository, DTO, and mapper
layers under `src/`.

## User login

`POST /API/login` accepts a JSON body containing `email` and `password`:

```json
{
  "email": "ada@example.com",
  "password": "a-long-example-password"
}
```

Emails are trimmed and lowercased; passwords are verified against the stored
Argon2id hash without trimming. Success returns `200` with:

```json
{
  "accessToken": "<signed JWT>",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "email": "ada@example.com",
    "name": "Ada Lovelace",
    "createdAt": "2026-01-01T00:00:00.000Z"
  }
}
```

Invalid input returns `400`. Unknown emails and incorrect passwords both return
`401` with `{"error":"Invalid email or password"}`. Passwords and hashes are never
returned or included in the JWT.

Set `JWT_SECRET` in your local environment before starting the API. Generate a
random secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
Use the generated value for `JWT_SECRET`; never commit it. The API requires at
least 32 bytes and fails at startup if the secret is missing or too short.

Tokens use HS256, expire after one hour, and identify the user by their internal
ID in `sub`. The issuer is `the-achievers-backend` and audience is
`the-achievers-api`. Keep the secret stable across restarts and private to trusted
servers. Product creation and deletion require admin tokens; catalogue reads,
registration, login and anonymous cart routes remain public. Protected routes
verify signature, algorithm, issuer,
audience, and expiry before trusting a token. Use HTTPS before public deployment.

Failed logins are limited to 5 per email and 30 per client IP per 15 minutes
(`429` with `Retry-After`); successful logins are not counted. The API trusts two
proxy hops (its Container Apps ingress and the frontend server), so callers in
front of it must forward the browser IP in `X-Forwarded-For`, as the frontend does.
For an Express/Nunjucks frontend, keep the token in its server-side session rather
than exposing it to browser scripts.

## Password reset

Two endpoints reset a password using the safe word chosen at registration. Both
accept JSON with `email` and `safeWord` (non-blank, at most 128 characters):

- `POST /api/reset-password/verify` checks the email and safe word.
- `POST /api/reset-password` checks them again and also needs `newPassword`
  (12 to 128 characters); it stores a new Argon2id hash.

Success returns `204` with no body. Invalid input returns `400`. An unknown
email, a wrong safe word, or a user with no safe word all return the same `401`
`{"error":"Invalid email or safe word"}`, and unknown emails still run a hash
comparison to keep timing similar. Attempts are limited to 5 per email per
15 minutes (`429` with `Retry-After`). Responses are `Cache-Control: no-store`.
Existing sessions and tokens are not revoked by a reset.

## Admin product updates

`PUT /api/products/:id` replaces all five editable fields: `name`, `description`,
`category`, `price` (pounds) and `stock`. Every field is required. Text and price
validation reuse the product-creation rules. Stock accepts a whole number or a
digits-only string between `0` and `2147483647`; fractional, negative and
partially numeric strings are rejected. IDs, ratings and review counts remain
server-managed.

The endpoint requires a valid admin login token. Success returns `200` with the
updated catalogue response and `Cache-Control: no-store`. Invalid input returns
`400` with field errors; a missing product returns `404`, including deletion
during an update. Unexpected database failures are logged and return a generic
`500`, never a misleading not-found response. No migration is needed.

Run `npm test -- tests/productUpdate.test.ts tests/productCreation.test.ts`.

## Admin product deletion

`DELETE /api/products/:id` permanently deletes a product. Supply the login JWT
in the `Authorization` header using the Bearer scheme. Only tokens with
`role: "admin"` are accepted. Missing, invalid or expired tokens return `401`;
authenticated non-admins receive `403`. Successful deletion returns `204` with no
body; a missing product (including a repeated deletion) returns `404` with
`{"error":"Product not found"}`. Unexpected failures are logged and return `500`
without exposing database details. Public product GET routes are unchanged.

Existing foreign keys cascade deletion to all cart items referencing that product.
This is permanent, not a soft delete; no schema migration is required. Running
the product seed again can recreate seeded products. Browser preflights from the
configured frontend origin allow the `Authorization` header.

Run `npm test -- tests/productDeletion.test.ts tests/products.test.ts tests/requireAdmin.test.ts`.
These isolated tests require no running database.

## Admin backup and restore

The deployed database is wiped on every restart or redeploy, so admins can
download a backup and restore it afterwards. Both routes need an admin Bearer
token (non-admins get `403`) and are written to the audit log.

- `POST /api/admin/backup` with `{"passphrase":"..."}` (12–128 characters)
  downloads users (with addresses and admin roles), products, carts, orders (with
  items), Stripe payments and reservations, and reviews as an
  `achievers-backup-<timestamp>.json` attachment.
- `POST /api/admin/backup/restore` with `{"passphrase":"...","backup":<file contents>}`
  restores it, up to 25 MB. A wrong passphrase or modified file returns `400`.
  Downloads that would exceed this limit are refused with `422`, so every
  backup that downloads can be restored.

The file is encrypted with AES-256-GCM using a key derived from the passphrase
with argon2id, because it contains password hashes. **A lost passphrase cannot
be recovered.** Restore only runs on a freshly seeded database (just the seeded
admin, the seeded products exactly as seeded with no catalogue edits, and no
other users, addresses, carts, orders, Stripe payments or reviews) and returns
`409` otherwise, so it cannot overwrite live data. Anything added since the last
backup is lost on a wipe, so back up regularly. Store backups somewhere safe and
never commit them; `achievers-backup-*.json` is git-ignored.

Run `set -a; . ./.env; set +a; npm test -- tests/backup.test.ts`. The database
tests create and drop their own temporary database.

## Local development

Ensure `.env` has a valid `DATABASE_URL`, `PORT`, and `JWT_SECRET`, then start
PostgreSQL and the API:

```sh
docker compose up -d
npm run dev
```

Database schema changes are managed with Prisma migrations in `prisma/migrations/`.

The backend Container App's Terraform configuration includes a PostgreSQL
sidecar for temporary development use. Its data is lost when the container is
replaced. The sidecar uses the `DB-ADMIN-PASSWORD` Key Vault secret; the
backend's existing `DATABASE_URL` must be configured separately to connect to
it with matching credentials and a `localhost` host. Before starting the API,
`BOOTSTRAP_DATABASE=true` waits for PostgreSQL and applies pending migrations;
it refuses non-local database hosts to avoid migrating the previous database.
Coordinate the secret change with deployment: changing it too early can disrupt
the current revision, while deploying with the old URL prevents startup. The
password in the URL must be percent-encoded if it contains special characters.
Migrations do not seed data, but `BOOTSTRAP_DATABASE=true` also runs the seed
below after migrating, so the products and admin account are restored after
every deployment. In Azure the admin password comes from the `ADMIN-PASSWORD`
Key Vault secret, which must exist before deploying. Adding the sidecar
increases the app's resource allocation and may incur charges.
Users have an auto-incrementing integer `id` primary key, and email addresses
remain unique. The ID is internal and is not included in registration responses.
The ID migration preserves existing users and assigns each one an ID.

Apply pending migrations and regenerate the Prisma client before starting the API:

```sh
npx prisma migrate deploy
npx prisma generate
```

### Seeding products and the admin account

Run the Prisma seed with `ADMIN_PASSWORD` set to create or update the shared
admin account in [prisma/admin.seed.json](./prisma/admin.seed.json). The committed
seed file contains only the admin email and name; provide the password through
the environment and never commit it:

```sh
ADMIN_PASSWORD='a-strong-password' npx prisma db seed
```

Without `ADMIN_PASSWORD`, admin seeding is skipped while product seeding still
runs.

The seeded admin cannot use admin endpoints, or change its password through
`PATCH /api/me/password` (`403`), until an operator with database access
activates it with a new password. Activation also signs out every existing
session for the account:

```sh
NEW_ADMIN_PASSWORD='another-strong-password' npm run activate-admin
```

## Stripe sandbox checkout

Account credit works without Stripe. Apply the database migration with
`npm run migrateExisting` and regenerate the Prisma client with `npm run prebuild`
before using either checkout path.

1. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run `stripe login`
   for the same sandbox as your API key.
2. Keep this command running (adjust the backend port if needed):
   `stripe listen --events checkout.session.completed,checkout.session.expired --forward-to http://localhost:3000/api/payments/stripe/webhook`
3. In the backend's local `.env` only, set `STRIPE_SECRET_KEY` to the sandbox
   secret key, `STRIPE_WEBHOOK_SECRET` to the signing secret printed by the listener,
   and `FRONTEND_URL` to the origin where you signed in (normally `http://localhost:8000`).
   The local shops on `http://localhost:8000` and `http://localhost:4173` do
   not share logins. When configured for either, Checkout uses the initiating
   shop's origin for both return URLs. Other deployments use `FRONTEND_URL` only.
   Do not put credentials in `.env.example` or the frontend. Restart the backend.
4. Sign in, add a product and select card checkout. Use a
   [Stripe test card](https://docs.stripe.com/testing) on the hosted page.
   Verify the order appears once and the credit balance does not change.

The cart and stock are reserved for about 30 minutes. To change the cart,
return to checkout and confirm cancellation. The backend checks Stripe for a
pending payment when you return and checks overdue reservations every minute
in case a webhook was missed. Do not disable
Stripe while payments are pending.
## Running with Docker

The [Dockerfile](./Dockerfile) builds the API as a multi-stage image
(`node:22-alpine`) that listens on port 3000.

Start the database (skip if it is already running):

```sh
docker compose up -d
```

Build the image:

```sh
docker build -t achievers-backend .
```

On a network that intercepts TLS (for example Kainos Zscaler), the Prisma
download during the build fails with `unable to get local issuer certificate`.
Export the Kainos CA certificates once, then pass them as a build secret. The
certificates are only used during the build and are not stored in the image:

```sh
security find-certificate -a -c "KAINOS" -p /Library/Keychains/System.keychain > ~/kainos-ca.pem
docker build --secret id=extra_ca,src=$HOME/kainos-ca.pem -t achievers-backend .
```

Run the container. `JWT_SECRET` must be at least 32 characters, and the
database host must be `host.docker.internal` rather than `localhost`:

```sh
docker run -d --name achievers-backend -p 3000:3000 \
  -e JWT_SECRET="a-secret-of-at-least-32-characters" \
  -e DATABASE_URL="postgresql://dev:dev@host.docker.internal:5432/app_dev?schema=public" \
  -e FRONTEND_ORIGIN="http://localhost:8000" \
  achievers-backend
```

Check it is running:

```sh
curl localhost:3000/health
```

Useful commands:

```sh
docker logs -f achievers-backend   # view logs
docker stop achievers-backend      # stop the container
docker rm achievers-backend        # remove it before running again
```

## Dependency updates

Dependabot opens weekly pull requests for npm, Docker, GitHub Actions, and Terraform updates,
configured in [`.github/dependabot.yml`](.github/dependabot.yml). Minor and patch npm
updates are grouped into one PR; major updates get their own PR. Review and merge these PRs
to keep dependencies current. Dependabot alerts for vulnerable dependencies appear in the
repository's **Security → Dependabot** tab once a repo admin enables them under
**Settings → Advanced Security**.

## Security scan results (Security tab)

Every scan in CI uploads its results to the repository's **Security → Code scanning** tab, so all open problems
in the latest version of `main` are listed in one place. Filter by **Tool** or use the `category` to see one scanner.

| Tool | What it checks | Category |
| --- | --- | --- |
| Gitleaks | Secrets committed to git history | `gitleaks` |
| Trivy | Known vulnerabilities in npm dependencies (`package-lock.json`, including dev dependencies) | `trivy-dependencies` |
| Trivy | Insecure Terraform and Dockerfile settings | `trivy-config` |
| Checkov | Insecure Terraform, GitHub Actions and Dockerfile settings | `checkov` |
| Trivy | Known vulnerabilities in the backend and frontend images | `trivy-backend-image`, `trivy-frontend-image` |
| OWASP ZAP | Missing security headers and other issues in the running API | `zap-baseline` |

- **Latest `main`:** the tab shows `main` by default. Alerts close automatically when a later scan no longer finds them.
- **Pull requests:** new alerts a PR introduces appear on the PR as annotations and in a **Code scanning results** check.
  Trivy scans only run on PRs with the `trivycheck` label, so other PRs report those configurations as missing.
- **False positives:** dismiss the alert in the Security tab with a reason so it stays hidden.
- ZAP findings are about URLs rather than files, so their location is the URL path (for example `api/products`).
- Fork PRs can't upload results to the Security tab.

## Security scanning (OWASP ZAP)

Every PR and push to `main` runs a **ZAP baseline scan** (the `ZAP baseline scan (report only)` job in CI).
It starts the backend image built in that run against a throwaway Postgres database and passively scans it for
issues such as missing security headers, cookie flags and information disclosure.

The scan is **report-only**: findings never fail the build or block a deploy.

**Where to find the results**
- **All findings:** the **Security → Code scanning** tab (filter by the `zap-baseline` category).
- **Quick view:** open the workflow run in the Actions tab and select the ZAP job; the findings table is in the job summary.
- **Full report:** download the `zap-report` artifact from the run and open `report_html.html` in a browser.

**How to read the report**
- Each alert has a **risk level** (High, Medium, Low, Informational) and a **confidence**.
- Start with High and Medium alerts. Each one lists the affected URLs, a description and a suggested fix.
- Raise a ticket for anything that needs fixing rather than ignoring it.

Note: the API has no OpenAPI spec, so ZAP can only see endpoints it can reach from the root URL. Coverage is mostly
response headers and the endpoints it finds directly.

## Deploying to prod

Only PRs with the `deploy-prod` label go to prod. When such a PR is merged to
`main`, the **Deploy to prod** job in [CI](.github/workflows/ci.yml) runs
`terraform plan` and `apply` with the image CI just pushed, after a reviewer
approves the `prod` environment. Merges without the label deploy to dev only.

While the label is on an open PR, the **Terraform plan (prod)** job previews
what merging would do to prod on every CI run, and never applies.

To deploy a PR that was merged without the label, or to roll back, add the
`deploy-prod` label to an earlier **merged** PR. The
[Roll back prod](.github/workflows/promote-prod.yml) workflow redeploys the
image CI built for that PR's merge commit, without rebuilding it, using
`main`'s Terraform so only the image changes. Check the older image still works
with the current settings first. To redeploy the same merged PR, remove the
label and add it again.

The prod frontend keeps its current image. Each deploy restarts the Postgres
sidecar, so the prod database is reset.

## Shopping cart

The API defaults to **http://localhost:3000** (`PORT` can override this).
The frontend can stay on **http://localhost:8000**. Browser requests from that
origin are allowed, including preflight requests with `X-Cart-Id`. Set
`FRONTEND_ORIGIN` if the frontend uses a different origin.

Every cart request must include `X-Cart-Id` containing the browser's cart UUID.
Generate it once in the frontend (for example, with `crypto.randomUUID()`) and
reuse it for that browser's cart. This is an anonymous cart identifier, not
user authentication; keep it private and use HTTPS outside local development.

| Method | Endpoint | JSON body | Behaviour |
| --- | --- | --- | --- |
| GET | `/api/cart` | None | Retrieve the cart |
| POST | `/api/cart/items` | `{"productId":"cue-1","quantity":1}` | Add units, incrementing an existing item |
| PATCH | `/api/cart/items/:productId` | `{"quantity":3}` | Set an existing item's quantity |
| DELETE | `/api/cart/items/:productId` | None | Remove an item (safe to repeat) |

All four endpoints return HTTP `200` with the current cart. No `country` or
`postcode` query parameters are required or validated:

```json
{
  "items": [
    {
      "product": {
        "id": "cue-1",
        "name": "Pro Series Maple Cue",
        "price": 89.99
      },
      "quantity": 2
    }
  ],
  "estimatedShippingCost": 0
}
```

Product IDs must match products in the database; `cue-1` above is illustrative.
Names and current prices always come from the backend product database, never
the browser. Prices are stored as integer pence and returned as numeric GBP
pounds with at most two decimal places. `estimatedShippingCost` is also returned
as numeric GBP pounds with at most two decimal places. The backend calculates
shipping from the cart's item prices and quantities.

Standard shipping is £4.99 (499 pence), free only when the subtotal is strictly
greater than £50.00 (5000 pence). Exactly £50.00 still pays £4.99; an empty cart
has no shipping cost. Calculate totals in integer pence, converting each unit
price to pence before multiplying by quantity.
The shared backend rule is
[`calculateShippingCostPence`](./src/shipping.ts), which takes a `bigint` subtotal
in pence and an `isEmpty` flag (a non-empty cart with only zero-priced items
still pays shipping). Account credit and Stripe checkout use this same rule.
No shipping zones, rates tables, or destination fields exist in the database,
so this shipping change requires no migration.

A new or empty cart returns HTTP `200` with
`{"items":[],"estimatedShippingCost":0}`; the frontend uses this to display
its empty-cart message.

Quantities must be integers from `1` to `99`, including the resulting
quantity after adding units. Use DELETE, not quantity zero, to remove a product.
Missing/invalid cart UUIDs, invalid quantities and malformed bodies return `400`.
Unknown products and PATCH requests for items not in that cart return `404`.
Products without a valid price cannot be added or updated (`409`); GET also
returns `409` if an existing item no longer has a valid price, but it can still
be removed. Errors use `{"error":"message"}`.

Carts with items persist in PostgreSQL as `Cart` records. Each cart's products
are represented by `CartItem` join records, which keep the per-product
quantity; they use a composite key of cart UUID and product ID. Adds use an
atomic increment to avoid lost updates from concurrent requests. Deleting a
cart or product also removes its cart items.

The schema is in [prisma/schema.prisma](./prisma/schema.prisma), and the cart
migrations are
[20261022110000_add_cart_items/migration.sql](./prisma/migrations/20261022110000_add_cart_items/migration.sql)
and
[20261022130000_add_carts/migration.sql](./prisma/migrations/20261022130000_add_carts/migration.sql).
The latter backfills cart records from existing cart items before adding the
cart-item relation. Apply pending migrations using the commands above before
starting the updated API. No seed changes are required.

Example request:

```sh
curl 'http://localhost:3000/api/cart' \
  -H 'X-Cart-Id: 8d0822af-42b7-4358-8dcd-88eabb610a30'
```

### Cart tests

`npm test` runs the cart HTTP contract and validation tests alongside the
existing tests.
