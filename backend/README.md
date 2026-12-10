# KalaSetu backend

Node.js, Express and MongoDB (Mongoose).

## Setup

```powershell
cd backend
npm install
copy .env.example .env   # then fill in your own values; never commit .env
npm run dev
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `npm start` | Start the server, with or without auto-restart |
| `npm run seed:students` | Add the fictional student records |
| `npm run seed:profiles` | Development only: add fictional verified users with profiles |
| `npm run remove:profiles` | Development only: remove the users added by `seed:profiles` |
| `npm run grant:welcome` | Development only: list accounts missing the one-time Welcome Credits and XP (`-- --apply` grants them) |
| `npm run dev:test-user` | Development only: create one unverified test user and print its ID |
| `npm run dev:test-user -- --remove` | Remove that test user |

On Windows PowerShell, use `npm.cmd` if scripts are blocked.

The development-only scripts and the `X-Dev-User-Id` login need `NODE_ENV=development` and
`ENABLE_DEV_AUTH=true`. Never point a development setup at a production database.

## Tests

```powershell
cd backend
npm install
npm test
```

| Command | What it runs |
|---|---|
| `npm test` | Everything (about 2 to 3 minutes against Atlas) |
| `npm run test:unit` | Pure rules and startup checks only; no database or `.env` needed |
| `npm run test:coverage` | Everything, with a coverage table for `src/` |
| `npm run test:cleanup` | Removes temporary databases left by a killed run, if over an hour old (`-- --all` for all) |
| `node --test tests/integration/phase2-auth.test.js` | One file |

On Windows PowerShell, use `npm.cmd` if scripts are blocked. The suite uses Node's built-in test
runner, so there are no extra packages.

### Requirements

- Node.js 22.12 or newer (so far run only on 24.15).
- A MongoDB **replica set**, such as Atlas. A plain local `mongod` cannot run transactions.
- `TEST_MONGODB_URI`, or else `MONGODB_URI`, set in the environment or `backend/.env`. Set
  `DNS_SERVERS=1.1.1.1` too if Atlas needs it.
- A database user allowed to read, write and create indexes in **other** databases on that cluster
  (for example the Atlas "read and write to any database" role).

### Safety

- Each integration file creates its own temporary database, `kalasetu_test_<time>_<random>`. Your
  application database is not opened. The helpers refuse to delete anything from other databases.
- The temporary collections are removed after each file, also when tests fail. If the process is
  killed, run `npm run test:cleanup`.
- All accounts are fictional and created by the tests. No seed data is needed.
- `.env` is only read. Your OTP secret, SMTP settings and development login are replaced during tests,
  and no email is sent.
- Application output is captured, not printed, and failures show statuses and error codes rather
  than response bodies.

### Layout

| Path | Contents |
|---|---|
| `tests/unit/` | Validation, distance, configuration and cookie settings |
| `tests/integration/phase1-*` | Profiles, discovery, filters, paging, recommendations |
| `tests/integration/phase2-*` | Eligibility, registration, login, cookies, logout, session requests |
| `tests/integration/phase3-*` | Location-based session completion, feedback, rewards and ratings |
| `tests/integration/platform.test.js` | Health, headers, errors, indexes, development login |
| `tests/helpers/` | Environment, temporary database, accounts and HTTP client |

### Not covered

- Real email delivery over SMTP (sending is replaced).
- MongoDB's automatic expiry deletion (only the indexes are checked).
- Real waiting: expiry and time windows are simulated by changing timestamps, and rate limits are
  reset by the tests.
- Browser enforcement of cookies and CORS, the frontend, and real GPS accuracy or faking.
- Rate limits behind a proxy or across several instances.
- `src/server.js` and `src/scripts/` (they would run against your configured database). They do not
  appear in the coverage table.
- Race tests send requests together but cannot force every possible ordering.
- The daily reward limit tests could fail if run exactly across midnight, India time.

### Adding tests

```js
import '../helpers/testEnv.js' // must stay first
import { it } from 'node:test'
import { call, expectStatus, person, useTestApp } from '../helpers/harness.js'

useTestApp()

it('shows my balance', async () => {
  const me = await person() // fictional, signed in, completed profile
  expectStatus(await call(me, 'GET', '/api/rewards/balance'), 200)
})
```

Name files `*.test.js`. Do not pass codes, tokens or connection strings to assertions that print
values, such as `assert.equal`; use `assert.ok(a === b, 'message')`.

## Simultaneous profile changes

`POST /api/profile` and `PATCH /api/profile` answer `409 PROFILE_CONFLICT` when another request
changed the profile at the same moment. Nothing from the refused request is saved. The client should
reload the profile and let the user try again.

## Sign-in (passwordless email codes)

| Endpoint | Body | Success |
|---|---|---|
| `POST /api/auth/register/request-otp` | `collegeEmail` | 200 |
| `POST /api/auth/register/verify-otp` | `collegeEmail`, `otp` | 201, creates the account and signs in |
| `POST /api/auth/login/request-otp` | `collegeEmail` | 200 |
| `POST /api/auth/login/verify-otp` | `collegeEmail`, `otp` | 200, signs in |
| `GET /api/auth/me` | | 200 when signed in |
| `POST /api/auth/logout` | | 204 |

Codes have 6 digits, last 5 minutes, allow 5 guesses, and can be requested once a minute and
5 times an hour per email. Sessions end after 7 days without activity.

The session is an HTTP-only cookie. A browser frontend must send requests with
`credentials: 'include'`.

Without real email, set `EMAIL_TRANSPORT=console` (development only); codes then appear in the
server terminal.

## Session requests and campus location checks

All endpoints need a signed-in, verified student with a completed profile.

| Endpoint | What it does |
|---|---|
| `POST /api/sessions/requests` | Send a request |
| `GET /api/sessions/requests/incoming` and `/outgoing` | Requests received or sent, newest first |
| `POST /api/sessions/requests/:publicId/accept` | Recipient only; body must include current `latitude` and `longitude`, checked against the 5 km campus radius |
| `POST /api/sessions/requests/:publicId/decline` | Recipient only |
| `POST /api/sessions/requests/:publicId/cancel` | Either participant |
| `GET /api/sessions/upcoming`, `/pending`, `/past` | Time-based lists; `/past` includes completed sessions |

Lists accept `page` and `limit` (default 10, maximum 50). More detail:
[docs/PHASE3_HANDOVER.md](docs/PHASE3_HANDOVER.md).

## Session end and feedback

| Endpoint | What it does |
|---|---|
| `GET /api/sessions/requests/:publicId/verification` | Returns whether either or both students confirmed the end location |
| `POST /api/sessions/requests/:publicId/end` | Both participants send current coordinates at the scheduled end; each must be within 5 km. Coordinates are checked and discarded. The second confirmation completes the session and awards XP. |
| `POST` and `GET /api/sessions/requests/:publicId/feedback` | Submit or read session feedback; hidden until both have written or 7 days pass. The learner may optionally gift up to 10 Recognition Credits to the instructor while submitting feedback. |
| `GET /api/rewards/balance` and `/transactions` | Your credits, XP and history |
| `GET /api/feedback/received` | Your received feedback and average |
| `GET /api/feedback/students/:publicId/rating` | Another student's average (needs 3 or more ratings) |

The session end and reward updates use MongoDB transactions, so the database must be a replica set (Atlas is).
The campus centre and radius are fixed in `src/utils/sessionRules.js`.

## Who appears in discovery

Only accounts with a verified college email and a completed profile. Completing a profile grants
10 Welcome Credits and 15 XP once, recorded in the reward transaction history. Students are identified
to each other by `publicId`, never by database ID or email. Session XP is awarded once per participant pair
per campus day; optional learner-to-instructor credit gifts are recorded as sent and received transactions.

## Rate limits (per 15 minutes)

| Endpoint | Limit |
|---|---|
| `POST /api/auth/check-eligibility` | 20 per IP address |
| `POST .../request-otp` (shared) | 30 per IP address |
| `POST .../verify-otp` (shared) | 60 per IP address |
| `POST /api/sessions/requests` | 20 per signed-in user |
| End-location confirmation and sending feedback (shared) | 40 per signed-in user |
| `/api/rewards` and `/api/feedback` (shared) | 200 per signed-in user |
| `GET /api/discovery` and `/recommendations` (shared) | 100 per signed-in user, and 600 per IP address |

## Production configuration

- **Proxy:** set `TRUST_PROXY_HOPS` to the exact number of proxies between visitors and the app
  (often `1` on a hosting platform; check your host's documentation). If it is too low, all
  visitors share one IP limit. If it is too high, visitors can fake their address and avoid
  the limits. Keep `0` when there is no proxy.
- **Listening address:** the server listens on `127.0.0.1` unless `HOST` is set. A host that
  connects to the app from outside the machine needs `HOST=0.0.0.0`.
- **Frontend:** in production (or with `SERVE_FRONTEND=true`) the backend also serves the built
  frontend from `frontend/dist`, so the whole site is one address. See `DEPLOY.md`.
- **Starting without a `.env` file:** use `npm run start:prod`. `npm start` reads `.env`.
- **Several instances:** rate limit counts are held in memory by each instance. Use a shared
  store (such as Redis) if you run more than one.
- **Environment:** set `NODE_ENV=production`, leave `ENABLE_DEV_AUTH` unset, use
  `EMAIL_TRANSPORT=smtp`, set a new `OTP_SECRET`, and remove sample users first.
- **Cookies:** outside development the session cookie requires HTTPS. It uses `SameSite=Lax`, so
  serve the frontend and API from the same site (for example `app.example.com` and
  `api.example.com`).
