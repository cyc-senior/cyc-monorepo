# cyc-senior

Turborepo monorepo: a Next.js frontend (`apps/frontend`) and a NestJS backend (`apps/backend`).

> **VPN required:** the AI features use the CPE AI Gateway
> (`gateway.ai.cpe.kmutt.ac.th`), which is only reachable from the **KMUTT VPN**.
> Connect to the KMUTT VPN before running design generation, feedback analysis
> or persona synthesis locally. Without it those requests fail; the rest of the
> backend works without the VPN.

## Development setup

**Prerequisites:** Node 20.19+, 22.12+ or 24+, pnpm 9 (`corepack enable`), Docker.

```bash
pnpm install                    # also runs `prisma generate`
docker compose up -d            # Postgres on :5432, Redis on :6379
pnpm env:init                   # creates apps/backend/.env with a random JWT secret
cp apps/frontend/.env.example apps/frontend/.env.local  # sets NEXT_PUBLIC_API_URL
pnpm db:migrate                 # apply migrations
pnpm db:seed                    # create the dev admin user (admin@senior.local)
pnpm dev                        # starts frontend on :3000 and backend on :4000
```

Before running the AI features, set `LLM_API_KEY` in `apps/backend/.env` and
connect to the KMUTT VPN (see the notice above).

### Commands

| Command                                  | Description                                              |
| ---------------------------------------- | -------------------------------------------------------- |
| `pnpm dev`                               | Run full monorepo (frontend :3000, backend :4000)        |
| `pnpm dev:frontend` / `pnpm dev:backend` | Run a single app                                         |
| `pnpm build`                             | Build all apps                                           |
| `pnpm lint`                              | Lint all apps                                            |
| `pnpm test`                              | Run unit tests                                           |
| `pnpm db:migrate`                        | Create/apply migrations (development)                    |
| `pnpm db:generate`                       | Regenerate the Prisma client                             |
| `pnpm db:studio`                         | Browse data in Prisma Studio                             |
| `pnpm db:reset`                          | Drop the dev database and re-apply every migration       |

> **Migrations are append-only.** Never edit, squash or delete a migration that
> has been merged: databases that already applied it would no longer match the
> history. Change the schema with a new migration instead (hand-write renames,
> since Prisma's generated SQL drops and recreates renamed tables).
>
> If your local database was created from the short-lived squashed
> `20261120060503_init` migration (on `feat/create-project`), Prisma will report
> it as missing: run `pnpm db:reset` once (this deletes local dev data).

### Local URLs

* **Frontend:** `http://localhost:3000`
* **Backend API & Swagger:** `http://localhost:4000/api`
* **OpenAPI JSON:** `http://localhost:4000/api-json`

### Signing in locally

You do not need Google credentials for development. Mint a token for the seeded
admin, or for another existing user:

```bash
pnpm dev:token                  # prints an access and a refresh token
pnpm dev:token --email a@b.com  # sign in as another existing user
```

Use the access token as a bearer token:

```bash
TOKEN=$(pnpm --silent dev:token --raw)
curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/api/users/me
```

To sign in to the **frontend** without Google, print a one-time sign-in link and
open it in the browser (with the backend and frontend running):

```bash
open "$(pnpm --silent dev:url)"                   # macOS; seeded admin
open "$(pnpm --silent dev:url --email a@b.com)"   # another existing user
```

The link points at `http://localhost:3000/auth/dev#refreshToken=...`. That page
exists only under `next dev` (404 in production builds) and stores the refresh
token as the session cookie, so reloads stay signed in. Each link works once;
run the command again for a new one.

In Swagger (`http://localhost:4000/api`), click **Authorize** and paste the token. Access tokens last 15
minutes (`JWT_ACCESS_TTL_SECONDS`); run the command again for a new one.

`pnpm db:seed` and `pnpm dev:token` refuse to run unless `NODE_ENV=development`
(set in `.env.example`).

### Admin portal

The sidebar shows **Admin portal** for platform admins. The **LLM jobs** page
shows design generation, prompt drafting, story generation, and feedback
analysis across workspaces. It shows each run's model, elapsed time, finish
time, and current stage. Active runs show an excerpt when the model streams
reasoning. Platform admins can terminate queued and running jobs. Project
activity shows the work performed by each job type and records terminations.
For prompt drafts created before run tracking, the recorded model and exact
start and finish times are unavailable.

Set `LLM_MODEL` to select the shared model for all AI jobs. Set
`LLM_REASONING_EFFORT` to a value supported by the provider (for Qwen3.8,
`low`, `medium`, or `xhigh`). Leaving it unset uses the provider's default.
`LLM_DISABLE_THINKING=true` takes precedence.

Apply the database migrations before starting the updated backend.
`pnpm db:seed` grants the development admin account access. In deployed
environments, grant access to an existing user by setting
`users."isPlatformAdmin"` to `true` through database administration. Workspace
roles do not grant platform access.

### Google sign-in (optional, to test the real flow)

1. In Google Cloud Console, create a _Web application_ OAuth client.
2. Add `http://localhost:4000/api/auth/google/callback` as an authorized redirect URI (or your production callback URL).
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_CALLBACK_URL=http://localhost:4000/api/auth/google/callback` in `apps/backend/.env`.
4. Open `http://localhost:4000/api/auth/google` in a browser, or click "Continue with Google" on `http://localhost:3000/signin`.
