"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import type { Place } from "@/lib/places";

export type MapHandle = { focus(lat: number, lng: number): void };

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const ISRAEL: [[number, number], [number, number]] = [[34.2, 29.45], [35.9, 33.35]];
const SOURCE = "places";

const toGeoJSON = (places: Place[]) => ({
  type: "FeatureCollection" as const,
  features: places.map(({ id, name, time, lat, lng, count }) => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [lng, lat] },
    properties: { id, name, count, time: time ?? "" },
  })),
});

export function ProtestMap({ places, ref }: { places: Place[]; ref: Ref<MapHandle> }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const latest = useRef(places);
  const moved = useRef(false);
  const [failed, setFailed] = useState(false);

  useImperativeHandle(ref, () => ({
    focus: (lat, lng) => {
      moved.current = true;
      map.current?.flyTo({ center: [lng, lat], zoom: 13 });
    },
  }));

  useEffect(() => {
    latest.current = places;
    map.current?.getSource<GeoJSONSource>(SOURCE)?.setData(toGeoJSON(places));
  }, [places]);

  useEffect(() => {
    let cancelled = false;
    let instance: MapLibreMap | undefined;

    (async () => {
      const maplibre = await import("maplibre-gl");
      if (cancelled) return;
      maplibre.setWorkerUrl(new URL("/maplibre/maplibre-gl-worker.mjs", location.origin).href);

      instance = new maplibre.Map({
        container: container.current!,
        style: STYLE,
        bounds: ISRAEL,
        fitBoundsOptions: { padding: 12 },
        maxZoom: 16,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });
      const m = instance;
      map.current = m;
      m.touchZoomRotate.disableRotation();
      m.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-left");

      // The panel changes height as data arrives; keep the whole country in view until someone moves the map.
      m.on("movestart", (event) => {
        if (event.originalEvent && event.originalEvent.type !== "resize") moved.current = true;
      });
      m.on("resize", () => {
        if (!moved.current) m.fitBounds(ISRAEL, { padding: 12, animate: false });
      });

      m.on("load", () => {
        for (const layer of m.getStyle().layers) {
          if (layer.type === "symbol" && JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name:latin")) {
            m.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:he"], ["get", "name"]]);
          }
        }

        const people = ["coalesce", ["get", "sum"], ["get", "count"]] as any;
        m.addSource(SOURCE, {
          type: "geojson",
          data: toGeoJSON(latest.current),
          cluster: true,
          clusterRadius: 14, // small, so neighbouring cities stay separate on the country view
          clusterMaxZoom: 12,
          clusterProperties: { sum: ["+", ["get", "count"]] },
        });
        m.addLayer({
          id: "crowds",
          type: "circle",
          layout: { "circle-sort-key": ["-", 0, people] },
          source: SOURCE,
          paint: {
            // Area, not radius, follows the head count.
            "circle-radius": ["interpolate", ["linear"], ["sqrt", people], 1, 13, 10, 20, 100, 40, 300, 64],
            "circle-color": "#e4371c",
            "circle-opacity": 0.9,
            "circle-stroke-width": 2,
            "circle-stroke-color": "#ffffff",
          },
        });
        m.addLayer({
          id: "crowd-counts",
          type: "symbol",
          source: SOURCE,
          layout: {
            "text-field": ["number-format", people, { locale: "en" }],
            "text-font": ["Noto Sans Bold"],
            "text-size": ["interpolate", ["linear"], ["sqrt", people], 1, 13, 100, 20],
            "text-allow-overlap": true,
          },
          paint: { "text-color": "#ffffff" },
        });

        m.on("click", "crowds", async (event) => {
          const feature = event.features?.[0];
          if (!feature || feature.geometry.type !== "Point") return;
          const center = feature.geometry.coordinates as [number, number];
          if (feature.properties.cluster) {
            const zoom = await m
              .getSource<GeoJSONSource>(SOURCE)!
              .getClusterExpansionZoom(feature.properties.cluster_id);
            m.easeTo({ center, zoom });
            return;
          }
          const count = Number(feature.properties.count).toLocaleString("he-IL");
          const time = feature.properties.time && ` (${feature.properties.time})`;
          new maplibre.Popup({ closeButton: false, offset: 16 })
            .setLngLat(center)
            .setText(`${feature.properties.name}${time}: ${count}`)
            .addTo(m);
        });
        m.on("mouseenter", "crowds", () => (m.getCanvas().style.cursor = "pointer"));
        m.on("mouseleave", "crowds", () => (m.getCanvas().style.cursor = ""));
      });
    })().catch((error) => {
      console.error("map failed", error);
      setFailed(true);
    });

    return () => {
      cancelled = true;
      instance?.remove();
      map.current = null;
    };
  }, []);

  return (
    <div className="map">
      <div ref={container} className="map-canvas" role="region" aria-label="מפת המפגינים" />
      {failed && <p className="map-failed">המפה לא נטענה בדפדפן הזה. המספרים לפי מקום מופיעים ברשימה.</p>}
    </div>
  );
}
