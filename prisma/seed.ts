import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

function makeToken() {
  return crypto.randomBytes(16).toString("hex");
}

function getDateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function main() {
  // Demo logins are public knowledge, so they must never reach a hosted database.
  const host = new URL(process.env.DATABASE_URL || "postgresql://missing").hostname;
  if (!["localhost", "127.0.0.1"].includes(host)) {
    throw new Error(`Refusing to add demo accounts to "${host}". Use "npm run account:set" instead.`);
  }

  console.log("Seeding VenueFlow database...");

  const adminPass = await bcrypt.hash("Admin@123", 10);
  const venuePass = await bcrypt.hash("Venue@123", 10);

  // 1. Bevelum IT Super Admin
  await prisma.user.upsert({
    where: { phone: "01700000000" },
    update: {
      name: "Bevelum IT Super Admin",
      email: "admin@bevelum.it",
      passwordHash: adminPass,
      role: "SUPER_ADMIN",
      twoFactorEnabled: false,
      isActive: true,
    },
    create: {
      name: "Bevelum IT Super Admin",
      email: "admin@bevelum.it",
      phone: "01700000000",
      passwordHash: adminPass,
      role: "SUPER_ADMIN",
      twoFactorEnabled: false,
      isActive: true,
    },
  });

  const logno1 = getDateOffset(12);
  const logno2 = getDateOffset(19);
  const offSeason1 = getDateOffset(35);

  // 2. Verified Venue 1: Demo Surma Convention Center
  const amanVenue = await prisma.venue.upsert({
    where: { slug: "demo-surma-convention-center" },
    update: {},
    create: {
      name: "Demo Surma Convention Center",
      nameBn: "ডেমো সুরমা কনভেনশন সেন্টার",
      slug: "demo-surma-convention-center",
      status: "VERIFIED",
      city: "Sylhet",
      area: "Zindabazar",
      address: "Plot 14, Kumarpara Road, Zindabazar, Sylhet 3100",
      phone: "01711000001",
      whatsapp: "01711000001",
      email: "info@surma.example",
      description:
        "Sylhet's premier air-conditioned convention complex designed for grand weddings, walima receptions, holud nights, corporate conferences, and diplomatic banquets with ample secured parking.",
      descriptionBn:
        "সিলেটের অন্যতম আধুনিক ও শীতাতপ নিয়ন্ত্রিত কনভেনশন সেন্টার। বিয়ে, ওয়ালিমা, গায়ে হলুদ, কর্পোরেট সেমিনার ও পারিবারিক অনুষ্ঠানের জন্য প্রশস্ত হলরুম ও নিজস্ব পার্কিং সুবিধা।",
      coverImageUrl:
        "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1600&q=80",
      galleryJson: JSON.stringify([
        "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1505236858219-8359eb29e329?auto=format&fit=crop&w=1200&q=80",
      ]),
      operatingHours: "09:00 AM - 11:30 PM",
      priceVisibility: "EXACT",
      vatPercent: 5,
      defaultSecurityDeposit: 25000,
      specialDatesJson: JSON.stringify({
        [logno1]: "LOGNO",
        [logno2]: "LOGNO",
        [offSeason1]: "OFF_SEASON",
      }),
      kycTradeLicense: "SYL-CC-2024-88412",
      kycTinNumber: "482910442190",
      kycNotes: "Verified on-site by Bevelum IT Sylhet field team.",
      subscriptionPlan: "GROWTH",
      subscriptionStatus: "ACTIVE",
    },
  });

  // Staff for Demo Surma
  await prisma.user.upsert({
    where: { phone: "01711000001" },
    update: {},
    create: {
      name: "Demo Owner",
      email: "owner@surma.example",
      phone: "01711000001",
      passwordHash: venuePass,
      role: "VENUE_OWNER",
      venueId: amanVenue.id,
      twoFactorEnabled: false,
    },
  });

  await prisma.user.upsert({
    where: { phone: "01711000002" },
    update: {},
    create: {
      name: "Farhana Akter",
      email: "reception@surma.example",
      phone: "01711000002",
      passwordHash: venuePass,
      role: "RECEPTIONIST",
      venueId: amanVenue.id,
    },
  });

  await prisma.user.upsert({
    where: { phone: "01711000003" },
    update: {},
    create: {
      name: "Kamrul Hasan",
      email: "finance@surma.example",
      phone: "01711000003",
      passwordHash: venuePass,
      role: "FINANCE_STAFF",
      venueId: amanVenue.id,
    },
  });

  // Halls for Demo Surma
  let grandCrystal = await prisma.hall.findFirst({
    where: { venueId: amanVenue.id, name: "Grand Crystal Hall" },
  });
  if (!grandCrystal) {
    grandCrystal = await prisma.hall.create({
      data: {
        venueId: amanVenue.id,
        name: "Grand Crystal Hall",
        nameBn: "গ্র্যান্ড ক্রিস্টাল হল",
        description:
          "Pillar-less chandelier ballroom with hydraulic bridal stage, dedicated VIP lounge, and full backup diesel generator.",
        imagesJson: JSON.stringify([
          "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=80",
          "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80",
        ]),
        capacityDining: 800,
        capacityWaiting: 1200,
        capacitySeminar: 1000,
        sizeSqFt: 11500,
        facilitiesJson: JSON.stringify([
          "Central AC",
          "Generator Backup",
          "Parking (120 cars)",
          "Grand Stage",
          "LED Lighting",
          "Sound System",
          "Bridal Room",
          "Elevator",
          "Prayer Room",
        ]),
        basePriceDay: 110000,
        basePriceNight: 140000,
        basePriceFullDay: 210000,
        weekendSurchargePercent: 15,
        peakSeasonSurchargePercent: 20,
        lognoSurchargePercent: 25,
        offSeasonDiscountPercent: 10,
        acIncludedHours: 5,
        acExtraHourRate: 3000,
        overtimeHourRate: 6000,
      },
    });
  }

  let royalMezzanine = await prisma.hall.findFirst({
    where: { venueId: amanVenue.id, name: "Royal Mezzanine Hall" },
  });
  if (!royalMezzanine) {
    royalMezzanine = await prisma.hall.create({
      data: {
        venueId: amanVenue.id,
        name: "Royal Mezzanine Hall",
        nameBn: "রয়্যাল মেজানাইন হল",
        description:
          "Intimate modern banquet space tailored for gaye holud, akht, birthday celebrations, and executive seminars.",
        imagesJson: JSON.stringify([
          "https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1200&q=80",
        ]),
        capacityDining: 350,
        capacityWaiting: 500,
        capacitySeminar: 400,
        sizeSqFt: 5200,
        facilitiesJson: JSON.stringify([
          "Central AC",
          "Generator Backup",
          "Parking (50 cars)",
          "Stage",
          "Sound System",
          "Projector",
          "Wi-Fi",
        ]),
        basePriceDay: 65000,
        basePriceNight: 80000,
        basePriceFullDay: 125000,
        weekendSurchargePercent: 12,
        peakSeasonSurchargePercent: 15,
        lognoSurchargePercent: 20,
        offSeasonDiscountPercent: 10,
        acIncludedHours: 5,
        acExtraHourRate: 2000,
        overtimeHourRate: 4000,
      },
    });
  }

  // Event Packages for Demo Surma
  const existingPkgs = await prisma.eventPackage.count({ where: { venueId: amanVenue.id } });
  if (existingPkgs === 0) {
    await prisma.eventPackage.createMany({
      data: [
        {
          venueId: amanVenue.id,
          hallId: grandCrystal.id,
          name: "Royal Wedding Night Package",
          nameBn: "রয়্যাল ওয়েডিং নাইট প্যাকেজ",
          eventType: "WEDDING",
          slotType: "NIGHT",
          price: 165000,
          outsideCateringCharge: 25000,
          lightingCharge: 18000,
          decorationCharge: 35000,
          inclusionsJson: JSON.stringify([
            "6 hours Central AC",
            "Basic floral stage frame",
            "Red carpet entry",
            "Bridal dressing room",
            "Full generator backup",
          ]),
        },
        {
          venueId: amanVenue.id,
          hallId: royalMezzanine.id,
          name: "Gaye Holud Signature Setup",
          nameBn: "গায়ে হলুদ সিগনেচার সেটআপ",
          eventType: "HOLUD",
          slotType: "NIGHT",
          price: 92000,
          outsideCateringCharge: 15000,
          lightingCharge: 10000,
          decorationCharge: 22000,
          inclusionsJson: JSON.stringify([
            "5 hours Central AC",
            "Sound system & DJ booth",
            "Ambient marigold warm lights",
            "Dedicated catering corridor",
          ]),
        },
      ],
    });
  }

  // Customers & Bookings for Demo Surma
  const cust1 = await prisma.customer.upsert({
    where: { venueId_phone: { venueId: amanVenue.id, phone: "+8801715223344" } },
    update: {},
    create: {
      venueId: amanVenue.id,
      name: "Mahmudur Rahman Chowdhury",
      phone: "+8801715223344",
      whatsapp: "+8801715223344",
      email: "mahmud.chowdhury@example.com",
      address: "Uposhohor Block D, Sylhet",
      internalNotes: "VIP referral from Sylhet Chamber. Confirmed wedding walima.",
    },
  });

  const cust2 = await prisma.customer.upsert({
    where: { venueId_phone: { venueId: amanVenue.id, phone: "+8801819556677" } },
    update: {},
    create: {
      venueId: amanVenue.id,
      name: "Nusrat Jahan Tania",
      phone: "+8801819556677",
      whatsapp: "+8801819556677",
      email: "nusrat.tania@example.com",
      address: "Amberkhana, Sylhet",
      internalNotes: "Requested temporary hold for sister's holud ceremony.",
    },
  });

  const cust3 = await prisma.customer.upsert({
    where: { venueId_phone: { venueId: amanVenue.id, phone: "+8801911887766" } },
    update: {},
    create: {
      venueId: amanVenue.id,
      name: "Sylhet Tech Forum",
      phone: "+8801911887766",
      whatsapp: "+8801911887766",
      email: "events@forum.example",
      address: "Zindabazar, Sylhet",
    },
  });

  const dateToday = getDateOffset(0);
  const dateConfirmed = getDateOffset(4);
  const datePartial = getDateOffset(7);
  const datePending = getDateOffset(10);

  // Confirmed booking (Today - NIGHT)
  let bk1 = await prisma.booking.findUnique({ where: { referenceCode: "VF-2612-AMN1" } });
  if (!bk1) {
    bk1 = await prisma.booking.create({
      data: {
        venueId: amanVenue.id,
        hallId: grandCrystal.id,
        customerId: cust1.id,
        referenceCode: "VF-2612-AMN1",
        trackingToken: makeToken(),
        eventDate: dateToday,
        timeSlot: "NIGHT",
        eventType: "RECEPTION",
        guestCount: 750,
        status: "CONFIRMED",
        source: "WALK_IN",
        rentAmount: 168000,
        addonsJson: JSON.stringify({ decoration: 25000, lighting: 12000 }),
        discountAmount: 5000,
        vatAmount: 10000,
        totalRentPayable: 210000,
        securityDepositRequired: 25000,
        notes: "Walima dinner service starts at 8:00 PM sharp.",
      },
    });
    await prisma.hallSlotLock.upsert({
      where: {
        hallId_eventDate_slotUnit: {
          hallId: grandCrystal.id,
          eventDate: dateToday,
          slotUnit: "NIGHT",
        },
      },
      update: {},
      create: {
        hallId: grandCrystal.id,
        eventDate: dateToday,
        slotUnit: "NIGHT",
        bookingId: bk1.id,
      },
    });

    await prisma.paymentTransaction.createMany({
      data: [
        {
          venueId: amanVenue.id,
          bookingId: bk1.id,
          receiptNumber: "RCP-2026-100101",
          category: "RENT_ADVANCE",
          amount: 100000,
          method: "BANK_TRANSFER",
          transactionRef: "DBBL-SYL-88912",
          recordedByName: "Kamrul Hasan",
          notes: "Initial booking confirmation advance",
        },
        {
          venueId: amanVenue.id,
          bookingId: bk1.id,
          receiptNumber: "RCP-2026-100102",
          category: "RENT_PARTIAL",
          amount: 50000,
          method: "BKASH_DIRECT",
          transactionRef: "BLC89D72KJ",
          recordedByName: "Kamrul Hasan",
          notes: "Second installment paid directly to venue bKash",
        },
        {
          venueId: amanVenue.id,
          bookingId: bk1.id,
          receiptNumber: "RCP-2026-100103",
          category: "SECURITY_DEPOSIT",
          amount: 25000,
          method: "CASH",
          transactionRef: "CASH-DS-09",
          recordedByName: "Kamrul Hasan",
          notes: "Refundable security deposit held separately from rent",
        },
      ],
    });
  }

  // On-hold booking (dateConfirmed - DAY)
  let bk2 = await prisma.booking.findUnique({ where: { referenceCode: "VF-2612-AMN2" } });
  if (!bk2) {
    bk2 = await prisma.booking.create({
      data: {
        venueId: amanVenue.id,
        hallId: royalMezzanine.id,
        customerId: cust2.id,
        referenceCode: "VF-2612-AMN2",
        trackingToken: makeToken(),
        eventDate: dateConfirmed,
        timeSlot: "DAY",
        eventType: "HOLUD",
        guestCount: 280,
        status: "ON_HOLD",
        source: "PHONE",
        holdExpiresAt: new Date(Date.now() + 36 * 60 * 60 * 1000),
        rentAmount: 74750,
        addonsJson: JSON.stringify({ decoration: 15000 }),
        discountAmount: 0,
        vatAmount: 4488,
        totalRentPayable: 94238,
        securityDepositRequired: 25000,
        notes: "Customer visiting tomorrow with advance cheque.",
      },
    });
    await prisma.hallSlotLock.upsert({
      where: {
        hallId_eventDate_slotUnit: {
          hallId: royalMezzanine.id,
          eventDate: dateConfirmed,
          slotUnit: "DAY",
        },
      },
      update: {},
      create: {
        hallId: royalMezzanine.id,
        eventDate: dateConfirmed,
        slotUnit: "DAY",
        bookingId: bk2.id,
      },
    });
  }

  // Confirmed Full-Day on Grand Crystal (datePartial) so calendar shows BOOKED
  let bk3 = await prisma.booking.findUnique({ where: { referenceCode: "VF-2612-AMN3" } });
  if (!bk3) {
    bk3 = await prisma.booking.create({
      data: {
        venueId: amanVenue.id,
        hallId: grandCrystal.id,
        customerId: cust3.id,
        referenceCode: "VF-2612-AMN3",
        trackingToken: makeToken(),
        eventDate: datePartial,
        timeSlot: "FULL_DAY",
        eventType: "SEMINAR",
        guestCount: 900,
        status: "CONFIRMED",
        source: "WALK_IN",
        rentAmount: 252000,
        addonsJson: JSON.stringify({ extraAcHours: 2 }),
        discountAmount: 10000,
        vatAmount: 12400,
        totalRentPayable: 260400,
        securityDepositRequired: 25000,
        notes: "Annual Sylhet Tech Summit — needs stage podium & projector.",
      },
    });
    for (const unit of ["DAY", "NIGHT"]) {
      await prisma.hallSlotLock.upsert({
        where: {
          hallId_eventDate_slotUnit: {
            hallId: grandCrystal.id,
            eventDate: datePartial,
            slotUnit: unit,
          },
        },
        update: {},
        create: {
          hallId: grandCrystal.id,
          eventDate: datePartial,
          slotUnit: unit,
          bookingId: bk3.id,
        },
      });
    }
  }

  // Pending Public Web request (no slot lock yet)
  let bk4 = await prisma.booking.findUnique({ where: { referenceCode: "VF-2612-AMN4" } });
  if (!bk4) {
    bk4 = await prisma.booking.create({
      data: {
        venueId: amanVenue.id,
        hallId: grandCrystal.id,
        customerId: cust2.id,
        referenceCode: "VF-2612-AMN4",
        trackingToken: makeToken(),
        eventDate: datePending,
        timeSlot: "NIGHT",
        eventType: "WEDDING",
        guestCount: 650,
        status: "PENDING",
        source: "PUBLIC_WEB",
        rentAmount: 168000,
        addonsJson: JSON.stringify({ outsideCatering: 25000 }),
        discountAmount: 0,
        vatAmount: 9650,
        totalRentPayable: 202650,
        securityDepositRequired: 25000,
        notes: "Submitted via public VenueFlow website.",
      },
    });
  }

  // 3. Verified Venue 2: Demo Barak Convention Hall (Isolated tenant!)
  const kushiaraVenue = await prisma.venue.upsert({
    where: { slug: "demo-barak-convention-hall" },
    update: {},
    create: {
      name: "Demo Barak Convention Hall",
      nameBn: "ডেমো বরাক কনভেনশন হল",
      slug: "demo-barak-convention-hall",
      status: "VERIFIED",
      city: "Sylhet",
      area: "South Surma",
      address: "Station Road, South Surma, Sylhet 3100",
      phone: "01711000004",
      whatsapp: "01711000004",
      email: "info@barak.example",
      description:
        "Expansive riverside convention destination in South Surma with dual banquet halls, landscaped courtyard lawn, and VIP parking for up to 200 vehicles.",
      descriptionBn:
        "দক্ষিণ সুরমায় অবস্থিত প্রশস্ত দুটি ব্যাংকোয়েট হল, উন্মুক্ত লন এবং ২০০টি গাড়ির ভিআইপি পার্কিং সুবিধাসহ আন্তর্জাতিক মানের কনভেনশন সেন্টার।",
      coverImageUrl:
        "https://images.unsplash.com/photo-1505236858219-8359eb29e329?auto=format&fit=crop&w=1600&q=80",
      galleryJson: JSON.stringify([
        "https://images.unsplash.com/photo-1505236858219-8359eb29e329?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1522413452208-996ff3f3e740?auto=format&fit=crop&w=1200&q=80",
      ]),
      operatingHours: "08:30 AM - 12:00 AM",
      priceVisibility: "EXACT",
      vatPercent: 0,
      defaultSecurityDeposit: 30000,
      specialDatesJson: JSON.stringify({
        [logno1]: "LOGNO",
      }),
      kycTradeLicense: "SYL-SS-2025-11023",
      kycTinNumber: "778812390011",
      subscriptionPlan: "ENTERPRISE",
      subscriptionStatus: "ACTIVE",
    },
  });

  await prisma.user.upsert({
    where: { phone: "01711000004" },
    update: {},
    create: {
      name: "Tariqul Islam",
      email: "owner@barak.example",
      phone: "01711000004",
      passwordHash: venuePass,
      role: "VENUE_OWNER",
      venueId: kushiaraVenue.id,
    },
  });

  let kushiaraHall = await prisma.hall.findFirst({
    where: { venueId: kushiaraVenue.id, name: "Padma Grand Ballroom" },
  });
  if (!kushiaraHall) {
    kushiaraHall = await prisma.hall.create({
      data: {
        venueId: kushiaraVenue.id,
        name: "Padma Grand Ballroom",
        nameBn: "পদ্মা গ্র্যান্ড বলরুম",
        description: "Flagship pillar-free convention ballroom accommodating up to 1,500 floating guests.",
        imagesJson: JSON.stringify([
          "https://images.unsplash.com/photo-1505236858219-8359eb29e329?auto=format&fit=crop&w=1200&q=80",
        ]),
        capacityDining: 1000,
        capacityWaiting: 1500,
        capacitySeminar: 1200,
        sizeSqFt: 14000,
        facilitiesJson: JSON.stringify([
          "Central AC",
          "Generator Backup",
          "Parking (200 cars)",
          "Grand Stage",
          "Sound System",
          "Bridal Suite",
          "Catering Kitchen",
        ]),
        basePriceDay: 135000,
        basePriceNight: 165000,
        basePriceFullDay: 260000,
        weekendSurchargePercent: 15,
        peakSeasonSurchargePercent: 20,
        lognoSurchargePercent: 25,
        offSeasonDiscountPercent: 10,
      },
    });
  }

  const kCust = await prisma.customer.upsert({
    where: { venueId_phone: { venueId: kushiaraVenue.id, phone: "+8801799112233" } },
    update: {},
    create: {
      venueId: kushiaraVenue.id,
      name: "Barak Confidential Client",
      phone: "+8801799112233",
      internalNotes: "Must NEVER be visible to Demo Surma tenant.",
    },
  });

  if (!(await prisma.booking.findUnique({ where: { referenceCode: "VF-2612-KSH1" } }))) {
    const kBk = await prisma.booking.create({
      data: {
        venueId: kushiaraVenue.id,
        hallId: kushiaraHall.id,
        customerId: kCust.id,
        referenceCode: "VF-2612-KSH1",
        trackingToken: makeToken(),
        eventDate: getDateOffset(5),
        timeSlot: "NIGHT",
        eventType: "WEDDING",
        guestCount: 950,
        status: "CONFIRMED",
        source: "WALK_IN",
        rentAmount: 198000,
        discountAmount: 0,
        vatAmount: 0,
        totalRentPayable: 198000,
        securityDepositRequired: 30000,
      },
    });
    await prisma.hallSlotLock.upsert({
      where: {
        hallId_eventDate_slotUnit: {
          hallId: kushiaraHall.id,
          eventDate: getDateOffset(5),
          slotUnit: "NIGHT",
        },
      },
      update: {},
      create: {
        hallId: kushiaraHall.id,
        eventDate: getDateOffset(5),
        slotUnit: "NIGHT",
        bookingId: kBk.id,
      },
    });
  }

  // 4. Verified Venue 3: Demo Garden Palace (STARTING_FROM pricing)
  const palaceVenue = await prisma.venue.upsert({
    where: { slug: "demo-garden-palace-sylhet" },
    update: {},
    create: {
      name: "Demo Garden Palace",
      nameBn: "ডেমো গার্ডেন প্যালেস",
      slug: "demo-garden-palace-sylhet",
      status: "VERIFIED",
      city: "Sylhet",
      area: "Upashahar",
      address: "Main Road, Block B, Shahjalal Upashahar, Sylhet",
      phone: "01711000005",
      whatsapp: "01711000005",
      email: "booking@garden.example",
      description:
        "Elegant royal-themed party centre in the heart of Upashahar, popular for family receptions, engagements, and community dinners.",
      descriptionBn:
        "শাহজালাল উপশহরের কেন্দ্রস্থলে অবস্থিত রাজকীয় ডেকোরেশনসমৃদ্ধ পার্টি সেন্টার। বিয়ে, এনগেজমেন্ট ও কর্পোরেট ডিনারের জন্য আদর্শ।",
      coverImageUrl:
        "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1600&q=80",
      galleryJson: JSON.stringify([
        "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=80",
      ]),
      operatingHours: "10:00 AM - 11:00 PM",
      priceVisibility: "STARTING_FROM",
      vatPercent: 0,
      defaultSecurityDeposit: 15000,
      kycTradeLicense: "SYL-UP-2024-44102",
      subscriptionPlan: "PILOT",
      subscriptionStatus: "TRIAL",
    },
  });

  await prisma.user.upsert({
    where: { phone: "01711000005" },
    update: {},
    create: {
      name: "Rafiqul Islam",
      email: "owner@garden.example",
      phone: "01711000005",
      passwordHash: venuePass,
      role: "VENUE_OWNER",
      venueId: palaceVenue.id,
    },
  });

  if (!(await prisma.hall.findFirst({ where: { venueId: palaceVenue.id } }))) {
    await prisma.hall.create({
      data: {
        venueId: palaceVenue.id,
        name: "Emerald Banquet Hall",
        nameBn: "এমেরাল্ড ব্যাংকোয়েট হল",
        capacityDining: 450,
        capacityWaiting: 650,
        capacitySeminar: 500,
        sizeSqFt: 6400,
        facilitiesJson: JSON.stringify([
          "AC",
          "Generator Backup",
          "Parking (60 cars)",
          "Stage",
          "Lighting",
          "Sound System",
        ]),
        basePriceDay: 70000,
        basePriceNight: 90000,
        basePriceFullDay: 145000,
      },
    });
  }

  // 5. Pending KYC Venue 4: Demo Heritage Banquet (Hidden from public until Super Admin approves)
  const pendingVenue = await prisma.venue.upsert({
    where: { slug: "demo-heritage-banquet" },
    update: {},
    create: {
      name: "Demo Heritage Banquet",
      nameBn: "ডেমো হেরিটেজ ব্যাংকোয়েট",
      slug: "demo-heritage-banquet",
      status: "PENDING_KYC",
      city: "Sylhet",
      area: "Zindabazar",
      address: "Jail Road Corner, Zindabazar, Sylhet",
      phone: "01711000006",
      whatsapp: "01711000006",
      email: "owner@heritage.example",
      description: "Boutique heritage banquet awaiting Bevelum IT KYC verification.",
      coverImageUrl:
        "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1600&q=80",
      kycTradeLicense: "SYL-PEND-99102",
      kycTinNumber: "110022993388",
      kycNotes: "Uploaded trade license copy for pilot verification.",
      subscriptionPlan: "PILOT",
      subscriptionStatus: "TRIAL",
    },
  });

  await prisma.user.upsert({
    where: { phone: "01711000006" },
    update: {},
    create: {
      name: "Nasir Uddin",
      email: "owner@heritage.example",
      phone: "01711000006",
      passwordHash: venuePass,
      role: "VENUE_OWNER",
      venueId: pendingVenue.id,
    },
  });

  if (!(await prisma.hall.findFirst({ where: { venueId: pendingVenue.id } }))) {
    await prisma.hall.create({
      data: {
        venueId: pendingVenue.id,
        name: "Heritage Main Floor",
        capacityDining: 300,
        capacityWaiting: 420,
        capacitySeminar: 350,
        basePriceDay: 55000,
        basePriceNight: 70000,
        basePriceFullDay: 110000,
        facilitiesJson: JSON.stringify(["AC", "Generator", "Parking"]),
      },
    });
  }

  // Notifications & Audit Log
  if ((await prisma.notificationLog.count({ where: { venueId: amanVenue.id } })) === 0) {
    await prisma.notificationLog.create({
      data: {
        venueId: amanVenue.id,
        bookingId: bk4.id,
        channel: "IN_APP",
        recipient: "Venue Staff",
        title: "New public booking request",
        message: `Nusrat Jahan Tania requested Grand Crystal Hall on ${datePending} (NIGHT). Ref: VF-2612-AMN4`,
      },
    });
  }

  if ((await prisma.auditLog.count()) === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          venueId: amanVenue.id,
          actorName: "Bevelum IT Super Admin",
          action: "VENUE_VERIFIED",
          targetType: "Venue",
          targetId: amanVenue.id,
          details: "Approved KYC documents for Demo Surma Convention Center (Pilot #1).",
        },
        {
          venueId: kushiaraVenue.id,
          actorName: "Bevelum IT Super Admin",
          action: "VENUE_VERIFIED",
          targetType: "Venue",
          targetId: kushiaraVenue.id,
          details: "Approved KYC documents for Demo Barak Convention Hall (Pilot #2).",
        },
        {
          venueId: pendingVenue.id,
          actorName: "Nasir Uddin",
          action: "VENUE_REGISTERED",
          targetType: "Venue",
          targetId: pendingVenue.id,
          details: "Submitted KYC registration for Demo Heritage Banquet.",
        },
      ],
    });
  }

  console.log("Seed completed successfully!");
  console.log("Super Admin: admin@bevelum.it / 01700000000 / Admin@123");
  console.log("Demo Surma Owner: owner@surma.example / 01711000001 / Venue@123");
  console.log("Demo Surma Reception: reception@surma.example / 01711000002 / Venue@123");
  console.log("Demo Surma Finance: finance@surma.example / 01711000003 / Venue@123");
  console.log("Demo Barak Owner: owner@barak.example / 01711000004 / Venue@123");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
