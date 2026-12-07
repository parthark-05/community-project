# KalaSetu

**KalaSetu** is a campus-only peer skill-sharing and hobby-exchange web application built for **RNS Institute of Technology (RNSIT)** students. Instead of paid tutoring, students trade what they know for what they want to learn—connecting with campus peers, verifying sessions within a 5 km radius of RNSIT, and recognizing each other with community feedback credits.

---

## Key Features

- **Two-Way Skill Discovery & Matching (`/explore`):** Browse campus peers by hobby category (*Music & Dance*, *Art & Craft*, *Technology & Editing*, *Wellness & Sports*), skill level (*Beginner*, *Intermediate*, *Advanced*), or automatic **Mutual 2-Way Swaps**, plus a quick **Open Campus Requests** board.
- **Campus Onboarding & Skill Setup (`/auth`):** RNSIT college email (`@rnsit.ac.in`) sign-in and 2-step onboarding where students list up to 3 skills they *Can Teach* and 3 skills they *Want to Learn*.
- **Dashboard & Swap Manager (`/dashboard`):** Manage incoming and outgoing skill-exchange requests, update personal skills, and track community recognition.
- **Live 5 km Campus Session Tracker:** Geofenced check-in/check-out flow verifying sessions within 5 km of RNSIT using a shared 4-digit session code.
- **Recognition Credits & XP Progression (Separate Systems):**
  - **Recognition Credits:** Peer-awarded feedback points (not money or booking fees). New accounts receive **10 Welcome Credits** from KalaSetu to thank their first instructor after learning.
  - **XP & Campus Ranks:** Activity progress earned automatically from confirmed sessions (`+15 XP` profile setup bonus, `+50 XP` learner session, `+75 XP` teacher session) across 4 tiers: *Curious Learner*, *Skill Swapper*, *Kala Mentor*, and *Setu Guide*.
- **Demo Mode (Invigilator / Preview Accounts):** Built-in sample RNSIT accounts (*Partha*, *Nithika*, *Prarthana*, *Riya*) to test the full end-to-end flow locally without a live backend.

---

## Current Frontend & Visual System

- **Stack:** React + Vite (`frontend/`)
- **Visual Direction:** Warm Dark Studio palette (`#161311` deep espresso canvas, `#201C19` card surfaces, `#F5F0E8` warm off-white typography, `#F97316` terracotta primary accent, and `#14B8A6` campus teal) with color-coded hobby badges and segmented skill-level bars.

### Run the Frontend Locally

```bash
cd frontend
npm install
npm run dev