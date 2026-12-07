# Phase 3 design: verification, completion, rewards and feedback

Numbers below are settings in `src/utils/sessionRules.js` and `src/utils/rewardRules.js`.

## Verification flow

All steps need a signed-in, verified participant of an `ACCEPTED` session request.

| Step | Who | When allowed |
|---|---|---|
| 1. Show a code | Either participant | From 15 minutes before the start until the scheduled end |
| 2. Enter the code | The **other** participant | Same window, within 10 minutes of the code being made |
| 3. Check in | **Both**, each sending their own location from within the campus radius | Same window, after step 2 |
| 4. Check out | **Both**, each sending their own location | From half the session length after check-in, until 2 hours after the scheduled end |
| 5. Complete | Either participant, once | After both have checked out |

- A code has 8 characters, is shown once and stored only as a keyed hash. A new code replaces the old
  one. Limits: 5 guesses per code, 10 codes per session, one new code every 30 seconds.
- Check-in has **begun** as soon as one participant's check-in location is accepted. From then on the
  request cannot be cancelled.
- A session is never completed just because its time has passed.

## Location rule and assumptions

- **Each participant must independently be within 5,000 metres of the RNSIT campus centre**
  (latitude 12.90111, longitude 77.51806), at check-in and again at check-out. The edge counts.
- The two participants are **not** compared with each other.
- The backend calculates the distance (Haversine formula). The centre and radius are fixed in
  `src/utils/sessionRules.js`; callers and environment settings cannot change them.
- A position is used for that one comparison and then discarded. **No coordinates or distances are
  stored, returned or logged.** Only who has checked in or out is recorded.
- A refused position changes nothing: the person may try again, and the other participant's check-in
  or check-out remains. Requests are rate limited per user.
- An accepted check-in or check-out waits for the partner until that step's window closes.
- Location comes from the user's device and **can be faked**. Treat it, together with the code, as a
  reasonable sign that two people met, not proof.

## Completion

`ACCEPTED` becomes `COMPLETED` only when both check-outs have passed. The status change, the release
of the active-request lock and all reward entries happen in one database transaction.

## Rewards (no money involved)

| Event | Credits | XP |
|---|---|---|
| Completed session, for each participant | 10 | 50 |
| Submitting feedback | 0 | 10 |

- Only one completed session per pair of students earns completion rewards on a given day (India time).
  Further sessions can still be completed.
- Every award is a permanent history entry. Balances change in the same transaction.

## Feedback

- Only participants of a `COMPLETED` session, once each, within 7 days of completion.
- Rating 1 to 5 (whole number), comment optional, up to 500 characters.
- **Hidden until both have submitted, or until the 7 days end**, so nobody can answer in retaliation.
- The recipient sees revealed ratings and comments. Other students see only an average and count, and
  only once there are at least 3 revealed ratings.
