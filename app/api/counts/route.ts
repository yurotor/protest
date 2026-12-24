import { db } from "@/lib/db";
import { groupCells } from "@/lib/places";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db()`
      SELECT lat::float8 AS lat, lng::float8 AS lng, count(*)::int AS count
      FROM checkins
      WHERE day = ((now() AT TIME ZONE 'Asia/Jerusalem') - interval '5 hours')::date
      GROUP BY lat, lng`;
    const places = groupCells(rows as { lat: number; lng: number; count: number }[]);
    const total = places.reduce((sum, place) => sum + place.count, 0);
    // The CDN answers map viewers, so the database sees one query every ~10 s per region.
    return Response.json(
      { total, places },
      {
        headers: {
          "Cache-Control": "no-store", // browsers always ask, so people see their own check-in land
          "Vercel-CDN-Cache-Control": "max-age=10, stale-while-revalidate=30",
        },
      },
    );
  } catch (error) {
    console.error("counts failed", error);
    return Response.json({ error: "server" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
