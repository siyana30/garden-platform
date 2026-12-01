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

// CARTO Voyager basemap. Requires a free API key (VITE_CARTO_API_KEY in .env).
// Attribution must stay visible: OpenStreetMap data and CARTO tiles.
const TILE_URL = `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${import.meta.env.VITE_CARTO_API_KEY ?? ""}`;
const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> © <a href="https://carto.com/attribution/">CARTO</a>';

// Esri satellite and topographic tiles (no key needed). Their terms need attribution
// and a check before commercial launch.
const ESRI_ATTRIBUTION = 'Tiles © <a href="https://www.esri.com">Esri</a>, Maxar, Earthstar Geographics';
const SATELLITE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const TOPO_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}";

interface Props {
  latitude: number | null;
  longitude: number | null;
  label: string;
}

// Map on CARTO basemap tiles. It opens on Bulgaria and zooms to the chosen place.
export function LocationMap({ latitude, longitude, label }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: false, attributionControl: true });
    const streets = L.tileLayer(TILE_URL, { maxNativeZoom: 18, maxZoom: 19, attribution: ATTRIBUTION });
    const satellite = L.tileLayer(SATELLITE_URL, { maxNativeZoom: 18, maxZoom: 19, attribution: ESRI_ATTRIBUTION });
    const topo = L.tileLayer(TOPO_URL, { maxNativeZoom: 18, maxZoom: 19, attribution: ESRI_ATTRIBUTION });
    streets.addTo(map);
    // Zoom buttons sit bottom-right, clear of the search box. The layer switch sits top-right.
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.control.layers({ Map: streets, Satellite: satellite, Topo: topo }, undefined, { position: "topright" }).addTo(map);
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
