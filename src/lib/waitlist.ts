import { buildWhatsAppUrl, getAppUrl } from "./phone";
import { dbDay, todayInDhaka } from "./pricing";
import type { Tx } from "./prisma";
import { getSlotUnitsForTimeSlot } from "./slots";

const OFFER_HOURS = 24;

/**
 * Offers free slots on this date to the longest-waiting people. Each person is offered once.
 * The offer does not reserve the slot: staff still place the hold.
 * shortcut: staff send the message by WhatsApp link, until automatic messages (step 10) exist.
 */
export async function offerFreedSlots(tx: Tx, hallId: string, eventDate: string) {
  if (eventDate < todayInDhaka()) return;
  const waiting = await tx.waitlistEntry.findMany({
    where: { hallId, eventDate: dbDay(eventDate), status: "WAITING" },
    include: { hall: { select: { name: true } }, venue: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (waiting.length === 0) return;

  const [locks, offers] = await Promise.all([
    tx.hallSlotLock.findMany({ where: { hallId, eventDate: dbDay(eventDate) }, select: { slotUnit: true } }),
    tx.waitlistEntry.findMany({ where: { hallId, eventDate: dbDay(eventDate), status: "OFFERED" }, select: { timeSlot: true } }),
  ]);
  const taken = new Set<string>([
    ...locks.map((l) => l.slotUnit),
    ...offers.flatMap((o) => getSlotUnitsForTimeSlot(o.timeSlot)),
  ]);

  for (const entry of waiting) {
    const units = getSlotUnitsForTimeSlot(entry.timeSlot);
    if (units.some((u) => taken.has(u))) continue;
    const { count } = await tx.waitlistEntry.updateMany({
      where: { id: entry.id, status: "WAITING" },
      data: { status: "OFFERED", offerExpiresAt: new Date(Date.now() + OFFER_HOURS * 3_600_000) },
    });
    if (count === 0) continue;
    units.forEach((u) => taken.add(u));
    await tx.notificationLog.create({
      data: {
        venueId: entry.venueId,
        channel: "WHATSAPP",
        recipient: entry.phone,
        title: "Waitlist: date is free",
        message: `${entry.hall.name} is free on ${eventDate} (${entry.timeSlot}). Tell ${entry.name} (${entry.phone}) within ${OFFER_HOURS} hours.`,
        whatsappUrl: buildWhatsAppUrl(entry.phone, waitlistOfferText(entry)),
      },
    });
  }
}

export function waitlistOfferText(entry: {
  name: string;
  eventDate: string;
  timeSlot: string;
  hall: { name: string };
  venue: { name: string; slug: string };
}) {
  return `Assalamu Alaikum ${entry.name}, ${entry.hall.name} at ${entry.venue.name} is now free on ${entry.eventDate} (${entry.timeSlot}, Bangladesh time). Please reply within ${OFFER_HOURS} hours to book it: ${getAppUrl()}/v/${entry.venue.slug}`;
}

/** Offers nobody answered in time go to the next person. */
export async function expireWaitlistOffers(prisma: Tx) {
  const lapsed = await prisma.waitlistEntry.findMany({
    where: { status: "OFFERED", offerExpiresAt: { lte: new Date() } },
    select: { id: true, hallId: true, eventDate: true },
  });
  for (const entry of lapsed) {
    const { count } = await prisma.waitlistEntry.updateMany({
      where: { id: entry.id, status: "OFFERED" },
      data: { status: "EXPIRED" },
    });
    if (count) await offerFreedSlots(prisma, entry.hallId, entry.eventDate);
  }
}
