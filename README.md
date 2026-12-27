# VenueFlow — Multi-Tenant Convention Hall SaaS & Discovery Platform

Prepared for **Bevelum IT** (Initial Market: Sylhet, Bangladesh).

VenueFlow connects convention halls and party centres to a strict multi-tenant SaaS dashboard while automatically publishing Google-indexed public microsites (`/v/venue-name`) and a central venue search directory (`/`).

## Stack
- **Next.js 15 (App Router)** + **React 19** + **TypeScript**
- **Tailwind CSS 3** + `Inter` & `Hind Siliguri` (English + বাংলা typography)
- **Prisma 6 ORM** + **PostgreSQL** everywhere (`npm run db:dev` runs a real local server, nothing to install)
- **Auth**: `bcryptjs` password hashing + `jose` HTTP-only JWT sessions + optional authenticator-app 2FA

## Three Interfaces
1. **Public Discovery & Venue Microsites**
   - `/` — Search verified convention halls by name, area/city, minimum guest capacity, and available date
   - `/v/[slug]` — SEO-indexed venue page (`generateMetadata` + Schema.org `EventVenue` JSON-LD), gallery, separate Dining/Waiting/Seminar capacities, live Day/Night availability calendar, Bangladesh-specific price calculator (Logno, Weekend Fri/Sat, Winter Peak, Off-Season, AC/Overtime, VAT, separate refundable security deposit), and zero-signup booking request form
   - `/track` — Customer booking tracker, opened with the booking phone number or the secret link sent to the customer
   - `/receipt/[receiptNumber]` — Printable bilingual (English & বাংলা) PDF receipt with WhatsApp sharing
   - `/sitemap.xml` & `/robots.txt` — Indexes verified convention halls only
2. **Venue Dashboard (`/dashboard`)**
   - Role-based access for `VENUE_OWNER`, `VENUE_MANAGER`, `RECEPTIONIST`, and `FINANCE_STAFF`
   - Strict tenant isolation: every query/mutation takes `venueId` exclusively from the verified session cookie
   - Atomic database-level double-booking protection via `HallSlotLock` (`@@unique([hallId, eventDate, slotUnit])`) inside transactions + automatic temporary hold expiration
   - Financial ledger tracking advance/partial/final rent separately from refundable security deposits across Cash, Bank Transfer, Pay Order/Cheque, Direct bKash, and Direct Nagad
3. **Bevelum IT Super Admin (`/admin`)**
   - Venue KYC review & verification (`VERIFIED`, `REJECTED`, `SUSPENDED`), subscription plans, platform stats, and system audit logs

## Quick Start (Windows PowerShell)
> Note: If PowerShell blocks `npm.ps1`, use `npm.cmd` and `npx.cmd`.

```bash
npm.cmd ci
cp .env.example .env      # then fill in JWT_SECRET
npm.cmd run db:dev        # keep this terminal open
```

In a second terminal:

```bash
npx.cmd prisma generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

Checks: `npm.cmd run verify:mvp` (slot locking) and, with the app running, `npm.cmd run verify:security` and `npm.cmd run verify:booking` (prices, refunds, waitlist, import). GitHub runs these three on every pull request. `npm.cmd run verify:ops` checks photos, the background job and alerts.

After changing `prisma/schema.prisma`, create a migration with `npx.cmd prisma migrate dev --name what_changed` and commit it.

Open http://localhost:3000.

https://venue-beige.vercel.app/

## Demo Accounts (local only)
`db:seed` refuses to run against a hosted database. For real accounts see [DEPLOYMENT.md](DEPLOYMENT.md).

| Role | Email | BD Mobile | Password | Tenant |
| --- | --- | --- | --- | --- |
| Super Admin | `admin@bevelum.it` | `01700000000` | `Admin@123` | Bevelum IT |
| Venue Owner | `owner@surma.example` | `01711000001` | `Venue@123` | Demo Surma Convention Center |
| Receptionist | `reception@surma.example` | `01711000002` | `Venue@123` | Demo Surma Convention Center |
| Finance Staff | `finance@surma.example` | `01711000003` | `Venue@123` | Demo Surma Convention Center |
| Venue Owner | `owner@barak.example` | `01711000004` | `Venue@123` | Demo Barak Convention Hall |
| Venue Owner (Pending KYC) | `owner@heritage.example` | `01711000006` | `Venue@123` | Demo Heritage Banquet |

Sample customer booking tracker reference: `VF-2612-AMN1` (phone: `01715223344`).
