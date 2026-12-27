# KalaSetu

KalaSetu is a campus peer skill-sharing app for students at RNS Institute of Technology (RNSIT). Students discover campus peers, request sessions to learn a skill, and share feedback after meeting.

**Live demo:** [KalaSetu on Render](https://kalasetu-9ea9.onrender.com)

## Features

- **Campus discovery:** Browse students and skills, view profiles, and request a session.
- **Verified student accounts:** Passwordless sign-in using an `@rnsit.ac.in` email address.
- **Session requests:** Send, accept, decline, or cancel a proposed campus meetup.
- **Session chat:** Both participants can open chat from an accepted request or the session tracker. Messages refresh periodically. Completed sessions have read-only chat history.
- **Location-based session flow:** The student accepting a request must be within 5 km of RNSIT. At the scheduled session end, both students confirm their current location within 5 km. The server checks coordinates and discards them; it does not save them.
- **Complaints:** Students can open the complaint button in the navigation bar, choose a category, and submit a subject and description. Their complaint history shows the current status. An admin review interface is planned future work.
- **Feedback after completion:** Once both students confirm the end location, the session completes and each student can submit a rating and optional comment. The learner can optionally gift up to 10 Recognition Credits to the instructor. Feedback stays hidden from the other student until both submit or the seven-day feedback window closes.
- **XP and Campus Ranks:** Completing a skill profile grants `10 Welcome Credits` and `+15 XP`. Confirmed sessions award `+50 XP` to the requester/learner and `+75 XP` to the recipient/teacher, at most once per pair each campus day. Rank tiers are *Curious Learner*, *Skill Swapper*, *Kala Mentor*, and *Setu Guide*.

## Deployment

The Render web service serves the built React frontend and Express API from one address. See [DEPLOY.md](DEPLOY.md) for the deployment and environment setup.

The current presentation deployment uses development email mode. Verification codes appear in the service logs instead of being emailed. Configure email delivery before opening the service to real students. Render Free may sleep after inactivity and usually wakes when the site is opened.

## Technology

- **Frontend:** React, Vite, CSS, Motion for React, and MapLibre GL JS (`frontend/`)
- **Backend:** Node.js and Express, with REST API endpoints (`backend/`)
- **Database:** MongoDB Atlas with Mongoose
- **Location:** Browser Geolocation API for session location checks
- **Hosting:** Render web service serving the frontend and backend
- **Design:** Warm Dark Studio theme

## Session flow

1. A student sends a request with a proposed time, duration, and meeting place.
2. The recipient chooses **Accept** while at RNSIT. The browser sends the current coordinates to the backend for the 5 km check.
3. At the scheduled end time, each student confirms their location from the dashboard. Both must be within the campus radius.
4. The backend completes the session, awards role-based XP, and makes the feedback form available to both students.

There is no generated or shared session code in this flow.

## Reward model

XP measures activity and consistency. It is separate from Recognition Credits, which are intended for peer appreciation. Completing a profile grants 10 Welcome Credits and 15 XP once. The learner can optionally gift up to 10 credits to the instructor with post-session feedback; both balances and ledger entries update together. Role-based XP is awarded at most once per pair each campus day.

## Backend scripts

Run these from `backend/`:

```bash
npm run test:unit
npm run seed:students
```

See [backend/README.md](backend/README.md) for backend setup, environment variables, API details, and test commands.
