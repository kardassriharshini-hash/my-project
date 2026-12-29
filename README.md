# CALL REMINDER

**Smart Real Estate CRM & AI-Powered Follow-up Management System**  
*Never Miss a Call. Never Forget a Customer.*

## Architecture

- **Frontend (`client/`)**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, React Router v6
- **Backend (`server/`)**: Node.js, Express, TypeScript, REST APIs, Zod validation, Helmet, CORS, Rate Limiting
- **Database**: PostgreSQL with Prisma ORM (`User`, `Employee`, `EmployeeRegistration`, `Customer`, `CallHistory`, `Reminder`, `Notification`, `CustomerAssignment`)
- **Auth**: JWT (httpOnly cookie + Bearer token) & bcryptjs password hashing with role-based access control (`ADMIN` / `EMPLOYEE`)
- **Excel/CSV**: Bulk import (preview, column mapping, duplicate & mobile validation, chunked batch insert) and Excel/CSV export via SheetJS (`xlsx`)
- **Notifications**: Database-backed reminder scheduler + in-app notification bell + Web Browser Notifications API
- **AI Engine**: Built-in explainable, data-grounded rule-based scoring engine (zero fabricated facts). Optionally enhances analysis using `GEMINI_API_KEY` or `OPENAI_API_KEY`.

## Setup

1. **Install dependencies**
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```

2. **Configure environment**
   Copy `server/.env.example` to `server/.env` and set your PostgreSQL `DATABASE_URL` and a strong `JWT_SECRET`:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/call_reminder?schema=public"
   JWT_SECRET="replace-with-a-strong-random-secret-at-least-32-chars"
   PORT=4000
   CLIENT_ORIGIN="http://localhost:5173"
   SEED_ADMIN_NAME="Abhi"
   SEED_ADMIN_EMAIL="admin@callreminder.com"
   SEED_ADMIN_PASSWORD="ChangeMe@123"
   ```

3. **Generate Prisma client, push schema & seed Admin (`Abhi`)**
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
   *(No fake customers or mock dashboard numbers are seeded.)*

4. **Run in development**
   In two terminals:
   ```bash
   npm run dev:server
   npm run dev:client
   ```
   Open `http://localhost:5173` and sign in with your seeded Admin email/password.

5. **Production build & start**
   ```bash
   npm run build
   npm start
   ```
   The Express server serves both `/api/*` and the compiled `client/dist` bundle.

## Privacy & Real-Data Safeguards

- **Admin Privacy**: Admin dashboards, reports, customer views, and call overviews aggregate performance metrics and outcomes without exposing employees' individual private call notes.
- **No Fake Call Logs**: Click-to-Call opens the device dialer (`tel:` URI). Automatic durations/logs are only recorded if a compatible telephony service sends signed events to `POST /api/calls/telephony-webhook` with `x-telephony-secret`.
- **Overdue History Preserved**: Past-due `PENDING` reminders are marked `OVERDUE` automatically and included in Admin performance reports. Rescheduling preserves the original reminder as `RESCHEDULED` linked via `rescheduledFromId`.
- **Explainable AI**: Analyses strictly reference real customer fields, call outcomes, note keywords, and reminder counts.
