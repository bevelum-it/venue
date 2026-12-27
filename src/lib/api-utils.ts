import { after, NextResponse } from "next/server";
import { sendErrorAlert } from "./alerts";
import { AuthError } from "./auth";
import { BookingConflictError, PriceChangeError } from "./booking-engine";
import { RuleError } from "./booking-rules";

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof BookingConflictError) {
    return NextResponse.json({ error: err.message }, { status: 409 });
  }
  if (err instanceof PriceChangeError) {
    return NextResponse.json(
      { error: err.message, priceChange: { oldTotal: err.oldTotal, newTotal: err.newTotal } },
      { status: 409 }
    );
  }
  if (err instanceof RuleError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof Error && err.message === "NOT_FOUND") {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }
  if (err instanceof Error && err.message === "HALL_NOT_FOUND") {
    return NextResponse.json({ error: "Selected hall not found in this venue" }, { status: 404 });
  }
  if (err instanceof SyntaxError) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  console.error("[API Error]", err);
  after(() => sendErrorAlert(err, "the API")); // sent after the reply, so the user does not wait
  return NextResponse.json(
    { error: "Something went wrong. Please try again." },
    { status: 500 }
  );
}
