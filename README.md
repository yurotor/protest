# אני בהפגנה

A one-tap protest check-in with a live map of head counts across Israel.

- **Protest locations:** edit `lib/locations.ts`. Check-ins within a location's radius count towards it; past check-ins are regrouped automatically.
- **Database:** Neon Postgres, table in `db/schema.sql`. One row per browser per protest day, first check-in wins (05:00 to 05:00 Israel time), position rounded to about 100 m.
- **Run locally:** `npm install && npm run dev` with `DATABASE_URL` in `.env.local`.
- **Deploy:** `npx vercel@latest --prod`
