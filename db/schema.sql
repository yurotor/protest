-- One row per phone per protest day. No names, IPs or browser details.
-- A protest day runs 05:00 to 05:00 Israel time, so counts survive midnight.
CREATE TABLE IF NOT EXISTS checkins (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_hash text NOT NULL,
  day date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Jerusalem') - interval '5 hours')::date,
  lat numeric(6,3) NOT NULL, -- 3 decimals is about 100 m
  lng numeric(6,3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (day, device_hash)
);
