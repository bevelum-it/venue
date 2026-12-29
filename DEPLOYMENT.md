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
| `CLOUDINARY_URL` | From the Cloudinary dashboard, under API Keys. Photo uploads are refused without it |
| `CRON_SECRET` | Another 32+ random characters, different from `JWT_SECRET` |
| `DISCORD_ALERT_WEBHOOK_URL` | Discord channel → Edit → Integrations → Webhooks |

Customers' booking links are signed with `JWT_SECRET`, so changing it breaks links already sent.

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

## 5. Background job (every minute)
`/api/cron` ends expired holds. It needs the header `Authorization: Bearer <CRON_SECRET>`.

- **Vercel Pro:** add this to `vercel.json`. Vercel sends the header itself.
  ```json
  "crons": [{ "path": "/api/cron", "schedule": "* * * * *" }]
  ```
- **Vercel Hobby:** do not add it. Hobby allows one run a day and the deploy fails. Use an outside scheduler such as cron-job.org: call `https://YOUR-SITE/api/cron` every minute with that header, and turn on its failure emails.

## 6. Backups
Turn on point-in-time recovery at the database provider. Once a month, prove that a backup can be restored. With the production `DIRECT_URL` set in the terminal:

```powershell
$env:PG_BIN="C:\Program Files\PostgreSQL\17\bin"
npm.cmd run verify:backup
```

It only reads the live database, restores into a throwaway one on your computer, compares every table and deletes the copy. `pg_dump` must be the same version as the server or newer.

## 7. Alerts and uptime
Unexpected errors post a short message to Discord, without customer data; details are in the Vercel logs. For downtime, add a free uptime monitor (e.g. UptimeRobot) on the home page, which also reads the database.

Uploaded photos live in Cloudinary under `venueflow/photos`, private papers under `venueflow/documents`.
