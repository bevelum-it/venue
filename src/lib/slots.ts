export function getSlotUnitsForTimeSlot(timeSlot: string): ("DAY" | "NIGHT")[] {
  if (timeSlot === "DAY") return ["DAY"];
  if (timeSlot === "NIGHT") return ["NIGHT"];
  return ["DAY", "NIGHT"]; // FULL_DAY and CUSTOM lock both units
}
