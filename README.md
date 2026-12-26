# VenueFlow — Multi-Tenant Convention Hall SaaS & Discovery Platform

Prepared for **Bevelum IT** (Initial Market: Sylhet, Bangladesh).

VenueFlow connects convention halls and party centres to a strict multi-tenant SaaS dashboard while automatically publishing Google-indexed public microsites (`/v/venue-name`) and a central venue search directory (`/`).

## Stack
- **Next.js 15 (App Router)** + **React 19** + **TypeScript**
- **Tailwind CSS 3** + `Inter` & `Hind Siliguri` (English + বাংলা typography)
- **Prisma 6 ORM** + **SQLite** (zero-setup local dev; switch `provider = "postgresql"` in `prisma/schema.prisma` for production)
- **Auth**: `bcryptjs` password hashing + `jose` HTTP-only JWT sessions + optional 2FA OTP flow

## Three Interfaces
1. **Public Discovery & Venue Microsites**
   - `/` — Search verified convention halls by name, area/city, minimum guest capacity, and available date
   - `/v/[slug]` — SEO-indexed venue page (`generateMetadata` + Schema.org `EventVenue` JSON-LD), gallery, separate Dining/Waiting/Seminar capacities, live Day/Night availability calendar, Bangladesh-specific price calculator (Logno, Weekend Fri/Sat, Winter Peak, Off-Season, AC/Overtime, VAT, separate refundable security deposit), and zero-signup booking request form
   - `/track` — Customer booking tracker with last-4-digit phone verification to unlock receipts
   - `/receipt/[receiptNumber]` — Printable bilingual (English & বাংলা) PDF receipt with WhatsApp sharing
   - `/sitemap.xml` & `/robots.txt` — Indexes verified convention halls only
2. **Venue Dashboard (`/dashboard`)**
   - Role-based access for `VENUE_OWNER`, `VENUE_MANAGER`, `RECEPTIONIST`, and `FINANCE_STAFF`
   - Strict tenant isolation: every query/mutation takes `venueId` exclusively from the verified session cookie
   - Atomic database-level double-booking protection via `HallSlotLock` (`@@unique([hallId, eventDate, slotUnit])`) inside serializable transactions + automatic temporary hold expiration
   - Financial ledger tracking advance/partial/final rent separately from refundable security deposits across Cash, Bank Transfer, Pay Order/Cheque, Direct bKash, and Direct Nagad
3. **Bevelum IT Super Admin (`/admin`)**
   - Venue KYC review & verification (`VERIFIED`, `REJECTED`, `SUSPENDED`), subscription plans, platform stats, and system audit logs

## Quick Start (Windows PowerShell)
> Note: If PowerShell blocks `npm.ps1`, use `npm.cmd` and `npx.cmd`.

```bash
cp .env.example .env
npm.cmd install
npx.cmd prisma generate
npx.cmd prisma db push
npm.cmd run db:seed
npm.cmd run verify:mvp
npm.cmd run dev
```

Open http://localhost:3000.

## Seeded Pilot Accounts
| Role | Email | BD Mobile | Password | Tenant |
| --- | --- | --- | --- | --- |
| Super Admin | `admin@bevelum.it` | `01700000000` | `Admin@123` | Bevelum IT |
| Venue Owner | `owner@amanullah.bd` | `01711000001` | `Venue@123` | Aman Ullah Convention Center |
| Receptionist | `reception@amanullah.bd` | `01711000002` | `Venue@123` | Aman Ullah Convention Center |
| Finance Staff | `finance@amanullah.bd` | `01711000003` | `Venue@123` | Aman Ullah Convention Center |
| Venue Owner | `owner@kushiara.bd` | `01711000004` | `Venue@123` | Kushiara International Convention Hall |
| Venue Owner (Pending KYC) | `owner@heritage.bd` | `01711000006` | `Venue@123` | Zindabazar Heritage Banquet |

Sample customer booking tracker reference: `VF-2612-AMN1` (phone last 4 digits: `3344`).
