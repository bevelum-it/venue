const QUIET_MS = 5 * 60 * 1000;
const lastSent = new Map<string, number>();

/** Tells the team's Discord channel about an unexpected error. Never throws. */
export async function sendErrorAlert(err: unknown, where: string) {
  const url = process.env.DISCORD_ALERT_WEBHOOK_URL;
  if (!url) return;

  // Error messages can hold names and phone numbers, so only the type and code leave the server.
  const { name = "Error", code = "" } = (err ?? {}) as { name?: string; code?: string };
  const summary = `${name} ${code}`.trim();

  // shortcut: one alert per problem per 5 minutes on each server instance; use Sentry if it gets noisy.
  const key = `${where}:${summary}`;
  if (Date.now() - (lastSent.get(key) ?? 0) < QUIET_MS) return;
  lastSent.set(key, Date.now());

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `VenueFlow error in ${where}: ${summary}. Details are in the server log, ${new Date().toISOString()}.`,
      }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) console.error("[Alert] Discord refused the alert:", res.status);
  } catch (alertErr) {
    console.error("[Alert] Could not reach Discord:", alertErr);
  }
}
