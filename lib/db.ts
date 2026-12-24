import { neon } from "@neondatabase/serverless";

let client: ReturnType<typeof neon<false, false>> | null = null;

export function db() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    client = neon(url);
  }
  return client;
}
