# VenueFlow — Production Deployment Guide (Vercel + PostgreSQL)

VenueFlow deploys cleanly on **Vercel** in **two modes**:
1. **Zero-Config Instant Preview (No env vars required)** — Automatically builds and seeds `prisma/seed.db`, traces it into serverless functions via `next.config.mjs`, and copies it to writable `/tmp/venueflow.db` on cold start so every page, login, booking, and tracker works immediately on `*.vercel.app`.
   > Note: Serverless `/tmp` storage is ephemeral across cold starts and regions. Connect a PostgreSQL database below for permanent production data!
2. **Persistent Production PostgreSQL** — As soon as you add `DATABASE_URL` (or connect Vercel Postgres / Neon / Supabase, which sets `POSTGRES_PRISMA_URL` / `POSTGRES_URL`), `scripts/vercel-build.mjs` automatically switches Prisma to PostgreSQL, pushes the schema, seeds initial pilot data idempotently, and connects permanently.

## 1. Import Project into Vercel (Works Immediately)
1. Push your repository to GitHub (connected to `origin/main`).
2. In **Vercel Dashboard → Add New Project**, import `sultanzms121-web/VenueFlow`.
3. Vercel automatically detects `vercel.json`:
   - Region: `sin1` (Singapore — lowest latency to Bangladesh)
   - Build Command: `npm run vercel-build` (`node scripts/vercel-build.mjs`)
4. Click **Deploy** — it succeeds out of the box even with zero environment variables configured.

## 2. Upgrade to Persistent PostgreSQL (Recommended for Live Venues)
Create a PostgreSQL database in the **Singapore (`sin1`)** region:
- **Neon** (recommended for Vercel serverless): https://neon.tech
- **Supabase**: https://supabase.com
- **Railway**: https://railway.app

Set the following under **Vercel → Project Settings → Environment Variables**, then click **Redeploy**:

| Variable | Example Value | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://user:pass@host/db?sslmode=require` | Triggers automatic PostgreSQL schema switching (`POSTGRES_PRISMA_URL`, `POSTGRES_URL`, and `STORAGE_DATABASE_URL` are also auto-detected) |
| `DIRECT_URL` | `postgresql://user:pass@direct-host/db?sslmode=require` | Optional; `POSTGRES_URL_NON_POOLING` / `DATABASE_URL_UNPOOLED` are also auto-detected and omitted cleanly if unset |
| `JWT_SECRET` | `<32+ char random secret>` | Used to sign HTTP-only `vf_session` cookies |
| `NEXT_PUBLIC_APP_URL` | `https://your-domain.vercel.app` | Optional — automatically falls back to `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` |

After deploying with PostgreSQL, change the default pilot passwords or enable 2FA in `/dashboard/team`!

## 3. Image Uploads in Production
- **Local / Persistent VPS**: Uploads save under `public/uploads/<venueId>/` (up to 5 MB).
- **Vercel Serverless**: Because Vercel's runtime filesystem is read-only, `/api/dashboard/upload` automatically stores uploaded images as inline data URLs (up to 2 MB) so cover, gallery, and hall uploads work out of the box without crashes. For large high-volume venue galleries, connect an object store such as **Vercel Blob**, **Cloudinary**, or **Cloudflare R2** inside `src/app/api/dashboard/upload/route.ts`.
