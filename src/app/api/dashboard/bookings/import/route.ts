import { NextRequest, NextResponse } from "next/server";
import { BOOKING_ROLES, requireVenueRole } from "@/lib/auth";
import { createStaffBooking } from "@/lib/staff-booking";
import { handleApiError } from "@/lib/api-utils";
import { toAsciiDigits } from "@/lib/phone";
import { fromNotebookDate } from "@/lib/pricing";

const MAX_ROWS = 100;

/** Notebook import. Every row goes through the same checks and slot lock as a normal booking. */
export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(BOOKING_ROLES);
    const body = await req.json();
    const rows = String(body.text || "")
      .split(/\r?\n/)
      .map((text, i) => ({ line: i + 1, text: text.trim() }))
      .filter((r) => r.text);
    if (rows.length === 0 || rows.length > MAX_ROWS) {
      return NextResponse.json({ error: `Paste between 1 and ${MAX_ROWS} lines.` }, { status: 400 });
    }

    const results: { line: number; ok: boolean; message: string }[] = [];
    for (const { line, text } of rows) {
      const cells = text.split(text.includes("\t") ? "\t" : ",").map((c) => c.trim());
      const [date = "", slot, customerName, customerPhone] = cells;
      const eventDate = fromNotebookDate(toAsciiDigits(date));
      const [advance, total] = [cells[4], cells[5]].map((c) => toAsciiDigits(c ?? ""));
      if (cells.length < 4 || cells.length > 6 || !/^\d*$/.test(advance) || !/^\d*$/.test(total)) {
        results.push({
          line,
          ok: false,
          message: "Use: date, slot, name, phone, advance, total. Write amounts without commas.",
        });
        continue;
      }
      try {
        const booking = await createStaffBooking(session, {
          hallId: body.hallId,
          eventDate,
          timeSlot: slot.toUpperCase().replace(/[ -]/g, "_"),
          customerName,
          customerPhone,
          advanceAmount: advance,
          customTotalRent: total,
          source: "PHONE",
          notes: "Imported from notebook",
        });
        results.push({ line, ok: true, message: `${booking.referenceCode}: ${eventDate} ${booking.timeSlot}` });
      } catch (err) {
        const { error } = await handleApiError(err).json();
        results.push({ line, ok: false, message: error });
      }
    }
    return NextResponse.json({ results });
  } catch (err) {
    return handleApiError(err);
  }
}
