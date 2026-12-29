# Connecting CALL REMINDER to Supabase (PostgreSQL)

Your Express + Prisma backend connects directly to Supabase's managed PostgreSQL database.

## Files Provided

1. **`server/supabase_schema.sql`** — Complete SQL schema matching `server/prisma/schema.prisma` 1:1 (all 10 enums, 8 tables, unique/performance indexes, foreign keys, `updatedAt` triggers, and RLS enabled to lock down Supabase's public PostgREST API).
2. **`server/.env.supabase.example`** — Ready-to-copy environment template for Supabase.

---

## Quick Setup (5 Steps)

### 1. Copy your Supabase Connection String
In Supabase Dashboard:
**Connect** → **Session pooler** *(easiest — works on IPv4 networks AND with `prisma db push` without changing `schema.prisma`)*:
```env
postgresql://postgres.YOUR_PROJECT_REF:YOUR_DB_PASSWORD@aws-0-YOUR_REGION.pooler.supabase.com:5432/postgres?sslmode=require
```
*(If your password has special characters like `@`, `#`, `%`, `:`, URL-encode them first.)*

### 2. Create `server/.env`
Copy `server/.env.supabase.example` to `server/.env`, then fill in:
- `DATABASE_URL` (your Supabase Session Pooler port `5432` URL)
- `JWT_SECRET` (any strong random 32+ character string)
- `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD` (your Admin `Abhi` login)

> **Optional — Transaction Pooler (port `6543`):**  
> If you use port `6543` (`?pgbouncer=true&sslmode=require`) for `DATABASE_URL`, also set `DIRECT_URL` (port `5432`) in `server/.env` and add this one line inside `datasource db` in `server/prisma/schema.prisma`:
> ```prisma
> datasource db {
>   provider  = "postgresql"
>   url       = env("DATABASE_URL")
>   directUrl = env("DIRECT_URL")
> }
> ```

### 3. Create the tables in Supabase
**Either Option A (SQL Editor — fastest):**
- Open **Supabase Dashboard → SQL Editor → New Query**
- Paste the entire contents of `server/supabase_schema.sql`
- Click **Run**

**Or Option B (Prisma push):**
```powershell
cd "c:\Users\Sri Harshini\Desktop\New folder"
npm.cmd --prefix server install
npm.cmd --prefix client install
npm.cmd run db:generate
npm.cmd run db:push
```

### 4. Generate Prisma client & seed Admin (`Abhi`)
```powershell
cd "c:\Users\Sri Harshini\Desktop\New folder"
npm.cmd --prefix server install
npm.cmd --prefix client install
npm.cmd run db:generate
npm.cmd run db:seed
```

### 5. Run on `localhost`
In two PowerShell windows:
```powershell
npm.cmd run dev:server
```
```powershell
npm.cmd run dev:client
```
Open **`http://localhost:5173`** and sign in with your `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

## Note on Supabase Client SDK
You do **not** need `@supabase/supabase-js` or a `SUPABASE_ANON_KEY` for this app because authentication, RBAC, and privacy rules (keeping employee call notes hidden from Admin) are enforced securely on the Express + Prisma backend.
