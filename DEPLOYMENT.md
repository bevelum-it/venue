# VenueFlow: Production Deployment (Vercel + PostgreSQL)

The build stops with an error if `DATABASE_URL` or `JWT_SECRET` is missing, so an unsafe version cannot go live.

## 1. Create the database
Create a PostgreSQL database in **Singapore** (Neon, Supabase or Railway) and turn on point-in-time recovery or daily backups.

## 2. Set the variables
In **Vercel → Project Settings → Environment Variables**:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled connection string, with `sslmode=require` |
| `DIRECT_URL` | Direct (unpooled) connection string, used for migrations |
| `JWT_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXT_PUBLIC_APP_URL` | Your public address, e.g. `https://venueflow.example` |

Give Preview deployments their own database. Every build runs `prisma migrate deploy` on the database it is given.

## 3. Deploy
Vercel runs `npm run vercel-build`: generate the client, apply migrations, build. It never adds demo data.

**If the database was already used by an older VenueFlow version** (created with `prisma db push`), back it up, then mark the first migration as done before deploying:

```bash
npx prisma migrate resolve --applied 20261227000000_init
```

An older version also added demo accounts with public passwords. Deactivate or delete them.

## 4. Create the Super Admin
From your computer, with the production `DATABASE_URL` and `DIRECT_URL` set in the terminal (PowerShell shown):

```powershell
$env:ACCOUNT_PHONE="01XXXXXXXXX"; $env:ACCOUNT_PASSWORD="a long unique password"; $env:ACCOUNT_NAME="Your Name"
npm.cmd run account:set
```

Sign in, open **Account security** and turn on two-factor login. The same command recovers any locked-out account: it sets a new password, turns 2FA off and signs out all devices.

## 5. Uploaded images
On Vercel, images are stored inside the database as text (2 MB limit each). Before adding many venues, connect object storage (Cloudflare R2, Vercel Blob or Cloudinary) in `src/app/api/dashboard/upload/route.ts`.
