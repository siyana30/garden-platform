import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./location-map.css";
import { useEffect, useRef } from "react";

// Bulgaria's extent, south-west and north-east corners. The map opens on this.
const BULGARIA: L.LatLngBoundsExpression = [
  [41.23, 22.35],
  [44.23, 28.62],
];
const PLACE_ZOOM = 13;

interface Props {
  latitude: number | null;
  longitude: number | null;
  label: string;
}

// OpenStreetMap map. It opens on Bulgaria and zooms to the chosen place.
export function LocationMap({ latitude, longitude, label }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    map.fitBounds(BULGARIA);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Move the marker and zoom to the place whenever it changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (latitude === null || longitude === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      map.fitBounds(BULGARIA);
      return;
    }
    const point: L.LatLngExpression = [latitude, longitude];
    if (!markerRef.current) {
      markerRef.current = L.marker(point, {
        icon: L.divIcon({ className: "map-pin", iconSize: [18, 18], iconAnchor: [9, 9] }),
        title: label,
      }).addTo(map);
    } else {
      markerRef.current.setLatLng(point);
    }
    map.flyTo(point, PLACE_ZOOM, { duration: 1.2 });
  }, [latitude, longitude, label]);

  return <div ref={containerRef} className="location-map" aria-label="Map of Bulgaria" role="region" />;
}
