import { NextResponse } from "next/server";
import { AuthError } from "./auth";
import { BookingConflictError } from "./booking-engine";

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof BookingConflictError) {
    return NextResponse.json({ error: err.message }, { status: 409 });
  }
  if (err instanceof Error && err.message === "NOT_FOUND") {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }
  if (err instanceof Error && err.message === "HALL_NOT_FOUND") {
    return NextResponse.json({ error: "Selected hall not found in this venue" }, { status: 404 });
  }
  console.error("[API Error]", err);
  return NextResponse.json(
    { error: err instanceof Error ? err.message : "Internal server error" },
    { status: 500 }
  );
}
