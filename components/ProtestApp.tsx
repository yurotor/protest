"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Place } from "@/lib/places";
import { Flag } from "./Flag";
import { ProtestMap, type MapHandle } from "./ProtestMap";

type Counts = { total: number; places: Place[] };
type Done = { place: string; at: number };
type Status = "idle" | "locating" | "sending";

const POLL_MS = 60_000;
/** Some in-app browsers never answer a location request at all. */
const LOCATE_LIMIT_MS = 45_000;
const DEVICE_KEY = "protest-device";
const DONE_KEY = "protest-checkin-v2";

const ERRORS: Record<string, string> = {
  denied:
    "הדפדפן חוסם את המיקום. אפשרו גישה למיקום בהגדרות ונסו שוב. אם הגעתם מתוך אפליקציה כמו אינסטגרם או פייסבוק, פתחו את הקישור ב-Safari או ב-Chrome.",
  unavailable: "לא הצלחנו למצוא את המיקום. ודאו ששירותי המיקום בטלפון פועלים ונסו שוב.",
  inaccurate: "המיקום שהתקבל לא מדויק מספיק. הפעילו ״מיקום מדויק״ עבור הדפדפן ונסו שוב.",
  outside: "אפשר לסמן הגעה רק מתוך ישראל.",
  blocked: "לא הצלחנו לאמת את הדפדפן. רעננו את העמוד ונסו שוב, או פתחו את הקישור ב-Safari או ב-Chrome.",
  server: "הסימון לא נשמר. בדקו את החיבור לאינטרנט ונסו שוב.",
};

const number = new Intl.NumberFormat("he-IL");
const clock = new Intl.DateTimeFormat("he-IL", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

/** Protest days run 05:00 to 05:00 Israel time, same as the database. */
const protestDay = (ms: number) =>
  new Date(ms - 5 * 3_600_000).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

// Private browsing can block storage; the check-in should still go through.
const memory = new Map<string, string>();
function load(key: string) {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}
function save(key: string, value: string) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function deviceId() {
  const existing = load(DEVICE_KEY);
  if (existing) return existing;
  const created = crypto.randomUUID();
  save(DEVICE_KEY, created);
  return created;
}

function position(options: PositionOptions) {
  return new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, options),
  );
}

function locateOrGiveUp() {
  const limit = new Promise<never>((_, reject) => setTimeout(() => reject("denied"), LOCATE_LIMIT_MS));
  return Promise.race([locate(), limit]);
}

/** One row per name: several unlisted spots can share a city. The biggest one is where a tap leads. */
function byName(places: Place[]) {
  const rows = new Map<string, Place>();
  for (const place of places) {
    const row = rows.get(place.name);
    if (row) row.count += place.count;
    else rows.set(place.name, { ...place });
  }
  return [...rows.values()].sort((a, b) => b.count - a.count);
}

async function locate() {
  if (!navigator.geolocation) throw "unavailable";
  try {
    return await position({ enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 });
  } catch (error) {
    if ((error as GeolocationPositionError).code === 1) throw "denied";
  }
  // GPS is often slow in a dense crowd; Wi-Fi and cell positioning is good enough.
  try {
    return await position({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 });
  } catch (error) {
    throw (error as GeolocationPositionError).code === 1 ? "denied" : "unavailable";
  }
}

export function ProtestApp() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [stale, setStale] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const map = useRef<MapHandle>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/counts");
      if (!response.ok) throw new Error(String(response.status));
      setCounts(await response.json());
      setStale(false);
    } catch {
      setStale(true);
    }
  }, []);

  useEffect(() => {
    const saved = load(DONE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Done;
      if (protestDay(parsed.at) === protestDay(Date.now())) setDone(parsed);
    }
    refresh();
    const tick = () => document.visibilityState === "visible" && refresh();
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);

  async function checkIn() {
    setError(null);
    setStatus("locating");
    try {
      const { coords } = await locateOrGiveUp();
      setStatus("sending");
      const response = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          device: deviceId(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw result.error;
      const next: Done = result;
      save(DONE_KEY, JSON.stringify(next));
      setDone(next);
      map.current?.focus(coords.latitude, coords.longitude);
      refresh();
      // The shared cache turns over every 10 s: the first call renews it, the second reads the result.
      setTimeout(refresh, 11_000);
      setTimeout(refresh, 14_000);
    } catch (reason) {
      setError(ERRORS[reason as string] ?? ERRORS.server);
    } finally {
      setStatus("idle");
    }
  }

  const busy = status !== "idle";
  const label = status === "locating" ? "מאתרים אתכם…" : status === "sending" ? "שומרים…" : "אני כאן";
  const rows = byName(counts?.places ?? []);

  return (
    <main>
      <ProtestMap ref={map} places={counts?.places ?? []} />

      <section className="panel" aria-label="סימון הגעה">
        <header>
          <h1>
            אני בהפגנה <Flag />
          </h1>
          <p className="total" aria-live="polite">
            <strong>{counts ? number.format(counts.total) : "–"}</strong>
            <span>סימנו הגעה היום</span>
          </p>
        </header>

        {done ? (
          <div className="done" role="status">
            <p>
              <b>נספרתם.</b> {done.place}, {clock.format(done.at)}
            </p>
          </div>
        ) : (
          <button className="checkin" onClick={checkIn} disabled={busy}>
            {label}
          </button>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {!done && (
          <p className="privacy">
            בלי שם ובלי הרשמה. נשמרים רק השעה, המיקום בעיגול ל-100 מטר וקוד אקראי שמונע ספירה כפולה.
          </p>
        )}

        {stale && <p className="error">הנתונים לא מתעדכנים כרגע. ננסה שוב בעוד רגע.</p>}

        {counts?.total === 0 && <p className="empty">עוד אין סימוני הגעה היום. אפשר להיות הראשונים.</p>}

        <ol className="places">
          {rows.map((place) => (
            <li key={place.id}>
              <button onClick={() => map.current?.focus(place.lat, place.lng)}>
                <span>
                  {place.name}
                  {place.time && <small>{place.time}</small>}
                </span>
                <strong>{number.format(place.count)}</strong>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
