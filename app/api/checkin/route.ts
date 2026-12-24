import { createHash } from "node:crypto";
import { checkBotId } from "botid/server";
import { db } from "@/lib/db";
import { inIsrael, placeName } from "@/lib/places";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Coarser than this is a guess from the network, not a position. */
const MAX_ACCURACY_M = 2000;

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** If the check itself is down, let people in: losing real protesters is worse than a few fakes. */
async function isBot() {
  try {
    return (await checkBotId()).isBot;
  } catch (error) {
    console.error("bot check unavailable", error);
    return false;
  }
}

export async function POST(request: Request) {
  if (await isBot()) return fail("blocked", 403);

  const body = await request.json().catch(() => null);
  const { lat, lng, accuracy, device } = body ?? {};

  if (![lat, lng, accuracy].every(Number.isFinite) || typeof device !== "string" || !UUID.test(device)) {
    return fail("invalid", 400);
  }
  if (!inIsrael(lat, lng)) return fail("outside", 422);
  if (accuracy > MAX_ACCURACY_M) return fail("inaccurate", 422);

  const deviceHash = createHash("sha256").update(device).digest("hex");
  const [rLat, rLng] = [Number(lat.toFixed(3)), Number(lng.toFixed(3))];

  try {
    // The unique (day, device_hash) key makes this idempotent: the first check-in of the day stands,
    // and any repeat changes nothing and gets that first check-in back.
    await db()`
      INSERT INTO checkins (device_hash, lat, lng)
      VALUES (${deviceHash}, ${rLat}, ${rLng})
      ON CONFLICT (day, device_hash) DO NOTHING`;
    const [saved] = await db()`
      SELECT lat::float8 AS lat, lng::float8 AS lng, created_at
      FROM checkins
      WHERE device_hash = ${deviceHash}
      ORDER BY day DESC
      LIMIT 1`;
    return Response.json({
      place: placeName(saved.lat, saved.lng),
      at: new Date(saved.created_at).getTime(),
    });
  } catch (error) {
    console.error("check-in failed", error);
    return fail("server", 503);
  }
}
