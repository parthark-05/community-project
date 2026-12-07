# Phase 3 handover (for Nithika)

## Where things stand

| Phase | Status |
|---|---|
| 1 | Done: student eligibility, profiles, discovery, search, filters, rule-based matching |
| 2 | Done: passwordless email-code sign-in, server-side sessions, session requests |
| 3 | Done: session codes, check-in and check-out, 5 km campus rule, completion, credits, XP, feedback |
| 4 | **Not started.** PDF certificates (PDFKit) |

The frontend in `frontend/` is not connected to the backend yet.

## Getting started

1. Get the `backend/` code. At the time of writing it had not been committed to Git.
2. In `backend/`: run `npm install`, then copy `.env.example` to `.env`.
3. Fill in `MONGODB_URI` and `OTP_SECRET` (your own random value of 32+ characters). Never commit `.env`.
4. For local work set `NODE_ENV=development` and `EMAIL_TRANSPORT=console`, so sign-in codes
   print in the server terminal.
5. If Atlas fails with `querySrv ECONNREFUSED`, set `DNS_SERVERS=1.1.1.1`.
6. With an empty database run `npm run seed:students`, then `npm run seed:profiles`
   (the second also needs `ENABLE_DEV_AUTH=true`).
7. `npm run dev`, then check `http://localhost:5000/api/health`.

Completion and feedback use database transactions, so MongoDB must be a replica set. Atlas is one.
A plain local `mongod` is not.

Setup, scripts, rate limits and deployment notes are in [../README.md](../README.md). The reasoning
behind the verification flow is in [PHASE3_DESIGN.md](PHASE3_DESIGN.md).

## Code map (`src/`)

| Area | Files |
|---|---|
| Sign-in and profile checks | `middleware/requireAuth.js`, `middleware/requireCompletedProfile.js` |
| Finding another student by public ID | `findDiscoverableUser` in `services/publicProfile.js` |
| Session requests | `models/SessionRequest.js`, `services/sessionRequest.service.js`, `utils/sessionRules.js`, `utils/sessionValidation.js` |
| Session codes | `services/sessionCode.service.js` |
| Check-in and check-out | `services/attendance.service.js`, `utils/geo.js` |
| Completion | `services/completion.service.js` |
| Credits and XP | `services/reward.service.js`, `models/RewardBalance.js`, `models/RewardTransaction.js`, `utils/rewardRules.js` |
| Feedback and ratings | `services/feedback.service.js`, `models/Feedback.js` |
| HTTP layer | `controllers/attendance.controller.js`, `routes/sessionRequest.routes.js`, `routes/recognition.routes.js`, `utils/attendanceValidation.js`, `utils/respond.js` |
| Sign-in sessions (cookies) | `models/Session.js`, `services/session.service.js` |

Naming: **`Session`** is a signed-in browser. **`SessionRequest`** is a learning meetup.

## Data

**SessionRequest**: `publicId`, `requester`, `recipient`, `startsAt`, `endsAt`, `durationMinutes`
(UTC; input and output date and time are India time), `location`, `message`, `status`, `respondedAt`,
`cancelledAt`, `cancelledBy`, `completedAt`, `activeKey` (one active request per pair), and
`attendance`: `codeHash`, `codeIssuedBy`, `codeIssuedAt`, `codeExpiresAt`, `codeAttempts`,
`codesIssued`, `codeVerifiedAt`, `checkInStartedAt`, `checkInBy`, `checkedInAt`,
`checkOutBy`, `checkedOutAt`.

| Collection | Contents | Unique |
|---|---|---|
| `RewardBalance` | `credits`, `xp` per user | user |
| `RewardTransaction` | History: `publicId`, user, request, `kind`, `reason`, `amount`, `balanceAfter`, `pairKey`, `day` | user + request + kind + reason |
| `Feedback` | `publicId`, request, author, recipient, `rating`, `comment`, `visibleAt` | request + author |

## Status changes

| From | To | Who | Condition |
|---|---|---|---|
| `PENDING` | `ACCEPTED` | Recipient | Before the start time |
| `PENDING` | `DECLINED` | Recipient | Before the start time |
| `PENDING` or `ACCEPTED` | `CANCELLED` | Either participant | Before the end time, and nobody has checked in |
| `ACCEPTED` | `COMPLETED` | Either participant | Both have checked out |

`DECLINED`, `CANCELLED` and `COMPLETED` are final. Nothing completes just because time passed.
An unanswered request past its start time stays `PENDING` with `expired: true`.

The pair can send a new request after completion, decline or cancellation, after an unanswered
request's start time, or after an unfinished session ends. If both checked in, they are held until
check-out closes (2 hours after the end).

## Verification flow

All times are relative to the scheduled session.

1. **Code**: either participant creates one, from 15 minutes before the start until the end.
2. **Verify**: the *other* participant types it, within 10 minutes.
3. **Check in**: both send their location, before the end.
4. **Check out**: both send their location again, from half the session length after check-in until
   2 hours after the end.
5. **Complete**: either participant.

Codes: 8 characters, stored only as a keyed hash, 5 guesses each, 10 per session, 30 seconds between
new ones. Capitals, spaces and hyphens are ignored when entered.

Location: **each** participant must be within **5,000 metres of the RNSIT campus centre**
(12.90111, 77.51806). The two are not compared with each other. A refused person can try again without
affecting the other. Positions are never stored.

## Session request API

Base path `/api/sessions`. Cookie sign-in; browsers must send `credentials: 'include'`. Every
endpoint on this page needs a signed-in, verified student with a completed profile.

| Method and path | Result |
|---|---|
| `POST /requests` | 201 `{ request }` |
| `GET /requests/incoming`, `GET /requests/outgoing` | `{ results, pagination }` |
| `POST /requests/:publicId/accept`, `/decline`, `/cancel` | 200 `{ request }` |
| `GET /upcoming`, `/pending` | `{ results, pagination }` |
| `GET /past` | Completed sessions, plus accepted ones whose end has passed (check `status`) |

Create body:

```json
{
  "recipientPublicId": "from discovery",
  "date": "2027-01-15",
  "startTime": "17:30",
  "durationMinutes": 60,
  "location": "RNSIT library",
  "message": "optional"
}
```

Limits: duration 15 to 240 minutes, location 2 to 80 characters, message up to 300, start time in the
future and within 90 days.

A `request` now also has `completedAt` and
`progress: { codeVerified, checkInStarted, checkedIn, checkedOut }`.

## Verification, completion and feedback API

Paths are under `/api/sessions/requests/:publicId`. Participants only.

| Method and path | Body | Success |
|---|---|---|
| `GET /verification` | | 200 `{ verification }` |
| `POST /code` | none | 201 `{ sessionCode, expiresAt }` (shown only here) |
| `POST /code/verify` | `{ "sessionCode": "ABCD2345" }` | 200 `{ verified: true }` |
| `POST /check-in` | `{ "latitude": 12.9, "longitude": 77.5 }` (numbers) | 200 `{ state: "WAITING_FOR_PARTNER", expiresAt }` or `{ state: "VERIFIED" }` |
| `POST /check-out` | same as check-in | same as check-in |
| `POST /complete` | none | 200 `{ request, rewards: { eligible, credits, xp } }` (`rewards` is the caller's) |
| `POST /feedback` | `{ "rating": 1-5, "comment": "optional" }` | 201 `{ feedback, visibleToOther, rewards }` |
| `GET /feedback` | | 200 `{ submitted, received, closesAt }` (`received` is `null` while hidden) |

`verification` is `{ status, code, checkIn, checkOut, checkInOpensAt, checkInClosesAt,
checkOutOpensAt, checkOutClosesAt, completedAt }`. `code` is `NONE`, `YOU_ARE_SHOWING`,
`READY_FOR_YOU_TO_ENTER` or `VERIFIED`. `checkIn` and `checkOut` are `NOT_STARTED`,
`WAITING_FOR_PARTNER`, `PARTNER_WAITING_FOR_YOU` or `VERIFIED`. The other person's updates are not
pushed, so the frontend should re-read this every few seconds while waiting.

## Credits, XP and ratings API

| Method and path | Success |
|---|---|
| `GET /api/rewards/balance` | `{ balance: { credits, xp } }` (your own) |
| `GET /api/rewards/transactions?page&limit` | `{ results, pagination }` (your own history) |
| `GET /api/feedback/received?page&limit` | `{ summary: { average, count }, results, pagination }` (your own, revealed only) |
| `GET /api/feedback/students/:publicId/rating` | `{ rating: { average, count }, minimumRatings }` (both `null` below 3 ratings) |

Pages default to 10 items, maximum 50. History entries are
`{ publicId, kind, reason, amount, balanceAfter, sessionRequestId, createdAt }`. Received feedback is
`{ rating, comment, createdAt, sessionRequestId, from }`.

## Errors

All errors are `{ code, message }`; validation errors add `errors: [{ field, message }]`.

| Status | Codes |
|---|---|
| 400 | `VALIDATION_ERROR`, `CANNOT_REQUEST_SELF`, `INVALID_OR_EXPIRED_CODE` |
| 401 | `UNAUTHENTICATED` |
| 403 | `EMAIL_NOT_VERIFIED`, `PROFILE_NOT_COMPLETED`, `NOT_RECIPIENT`, `CANNOT_VERIFY_OWN_CODE`, `ORIGIN_NOT_ALLOWED` |
| 404 | `RECIPIENT_NOT_FOUND`, `REQUEST_NOT_FOUND` (also for non-participants), `STUDENT_NOT_FOUND` |
| 409 | `PROFILE_CONFLICT` (profile changed at the same moment; reload and retry), `ACTIVE_REQUEST_EXISTS`, `INVALID_STATUS`, `REQUEST_EXPIRED`, `TOO_EARLY`, `WINDOW_CLOSED`, `CHECK_IN_STARTED`, `CODE_ALREADY_VERIFIED`, `CODE_NOT_VERIFIED`, `ALREADY_SUBMITTED`, `ALREADY_CHECKED_IN`, `ALREADY_CHECKED_OUT`, `NOT_CHECKED_IN`, `NOT_CHECKED_OUT`, `ALREADY_COMPLETED`, `SESSION_NOT_COMPLETED`, `FEEDBACK_ALREADY_SUBMITTED`, `FEEDBACK_CLOSED` |
| 422 | `OUTSIDE_CAMPUS_AREA` |
| 429 | `TOO_MANY_REQUESTS`, `CODE_COOLDOWN`, `CODE_LIMIT_REACHED` |

## Rewards and feedback rules

| Event | Credits | XP |
|---|---|---|
| Completed session, each participant | 10 | 50 |
| Submitting feedback | 0 | 10 |

- One rewarded session per pair per day (India time). Others complete with `rewards.eligible: false`.
- Amounts are set in `utils/rewardRules.js`. Credits have no money value and cannot be spent yet.
- Feedback: once per participant, within 7 days of completion, rating 1 to 5, comment up to 500.
- Feedback is hidden until both have written, or until the 7 days end.

## Rules to keep

- Take the acting user from `req.user`, never from the request body.
- Never return emails or database IDs. Build responses field by field.
- Change state with a conditional update or a transaction, so simultaneous requests cannot both succeed.
- Change balances only through `award` in `reward.service.js`.
- Never log or store session codes or coordinates.
- Outsiders get `404`, so they cannot learn that a request exists.

## Manual testing (PowerShell)

Needs `NODE_ENV=development`, `ENABLE_DEV_AUTH=true` and `EMAIL_TRANSPORT=console`.

```powershell
# Terminal 1, in backend/
npm.cmd run seed:profiles
npm.cmd run dev
```

```powershell
# Terminal 2: sign in two sample students. Read each code from terminal 1.
$base = 'http://127.0.0.1:5000/api'
function Send-Json($who, $path, $body) {
  Invoke-RestMethod "$base$path" -Method Post -WebSession $who -ContentType 'application/json' -Body ($body | ConvertTo-Json)
}
function Connect-Student($email) {
  $web = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  Send-Json $web '/auth/login/request-otp' @{ collegeEmail = $email } | Out-Null
  $otp = Read-Host "Code for $email"
  Send-Json $web '/auth/login/verify-otp' @{ collegeEmail = $email; otp = $otp } | Out-Null
  $web
}
$asha = Connect-Student 'demoasha22cs@rnsit.ac.in'
$bharat = Connect-Student 'demobharat22ec@rnsit.ac.in'

# A 15-minute session starting in 3 minutes (this PC's clock must be on India time)
$bharatId = (Invoke-RestMethod "$base/auth/me" -WebSession $bharat).user.publicId
$start = (Get-Date).AddMinutes(3)
$new = Send-Json $asha '/sessions/requests' @{ recipientPublicId = $bharatId; date = $start.ToString('yyyy-MM-dd'); startTime = $start.ToString('HH:mm'); durationMinutes = 15; location = 'Library' }
$r = "/sessions/requests/$($new.request.publicId)"
Send-Json $bharat "$r/accept" @{}

# Code, then check-in (made-up coordinates)
$code = Invoke-RestMethod "$base$r/code" -Method Post -WebSession $asha
Send-Json $bharat "$r/code/verify" @{ sessionCode = $code.sessionCode }
$here = @{ latitude = 12.9011; longitude = 77.5181 }
Send-Json $asha "$r/check-in" $here
Send-Json $bharat "$r/check-in" $here

# Wait 8 minutes (half the session), then check out and finish
Send-Json $asha "$r/check-out" $here
Send-Json $bharat "$r/check-out" $here
Invoke-RestMethod "$base$r/complete" -Method Post -WebSession $asha
Send-Json $asha "$r/feedback" @{ rating = 5; comment = 'Great session' }
Send-Json $bharat "$r/feedback" @{ rating = 4 }
Invoke-RestMethod "$base/rewards/balance" -WebSession $asha
Invoke-RestMethod "$base/feedback/received" -WebSession $asha
```

To try a refusal, give one person `latitude = 13.0` (about 11 km from campus) at check-in.

`npm run remove:profiles` removes the sample users only. Their session requests, rewards and
feedback stay in the database, so use this on a development database.

## Decisions to confirm with the team

- The frontend map places RNSIT at `12.90179, 77.51838`, about 80 metres from the backend's
  `12.90111, 77.51806`. Use the backend values in the frontend if it ever shows the radius.
- Reward amounts, the daily pair limit, and what credits are for.
- The feedback window and the minimum of 3 ratings for a public average.
- What earns a certificate (Phase 4).

## Known gaps

- Browser location can be faked, and the two people could share the code remotely. Completion is a
  reasonable sign of a meeting, not proof.
- If one person starts check-in and the other never does, or never checks out, the session cannot be
  cancelled or completed. There is no dispute or admin process.
- No reversal of rewards, and no reporting or moderation of feedback comments.
- One person could farm rewards using several partners or accounts; only repeats within a pair are limited.
- Rate limit counts are held in memory.
- No check for overlapping sessions, no editing of pending requests, no notifications.
- The frontend session form has no duration field and still shows password-based sign-in.
- Development-only login (`middleware/devAuth.js`) and sample users must not reach production.

## Tests

Run `npm test` in `backend/` before and after changes. See "Tests" in [../README.md](../README.md).
