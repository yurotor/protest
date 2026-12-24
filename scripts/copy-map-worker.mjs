// MapLibre runs its tile parsing in a worker file that the bundler does not emit,
// so it is served from /public instead.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  cpSync(`node_modules/maplibre-gl/dist/${file}`, `public/maplibre/${file}`);
}
