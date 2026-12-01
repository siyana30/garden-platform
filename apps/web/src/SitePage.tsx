import { useEffect, useState, type FormEvent } from "react";
import {
  deleteSiteFile,
  getClimate,
  getSite,
  saveSite,
  searchPlaces,
  siteFileUrl,
  uploadSiteFile,
  type Brief,
  type Climate,
  type PlaceResult,
  type Site,
  type SiteFileKind,
} from "./api";
import { BriefSummary } from "./BriefSummary";
import "./site.css";

const KIND_LABELS: Record<SiteFileKind, string> = {
  sketch: "Sketch",
  cadastral: "Cadastral map",
  other: "Other",
};
const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";
const MAX_MB = 15;

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
}

const show = (value: number | null, unit: string) => (value === null ? "No data" : `${value} ${unit}`);

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface Props {
  brief: Brief;
  onBack: () => void;
}

// Step 2: find the place, see what is already known about it, and add sketches or cadastral maps.
export function SitePage({ brief, onBack }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [climate, setClimate] = useState<Climate | null>(null);
  const [climateError, setClimateError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<SiteFileKind>("sketch");
  const [uploading, setUploading] = useState(false);

  async function loadClimate() {
    setClimateError(null);
    try {
      setClimate(await getClimate(brief.id));
    } catch (err) {
      setClimate(null);
      setClimateError(messageOf(err));
    }
  }

  useEffect(() => {
    getSite(brief.id)
      .then((loaded) => {
        setSite(loaded);
        if (loaded.latitude !== null) void loadClimate();
      })
      .catch((err) => setError(messageOf(err)));
    // loadClimate reads brief.id, which is the only input that changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief.id]);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSearching(true);
    try {
      setResults(await searchPlaces(query.trim()));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSearching(false);
    }
  }

  async function choosePlace(place: PlaceResult) {
    setError(null);
    try {
      const saved = await saveSite(brief.id, place);
      setSite(saved);
      setResults([]);
      setQuery("");
      setClimate(null);
      void loadClimate();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("file") as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      setError("Choose a file first.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`The file is larger than ${MAX_MB} MB.`);
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const saved = await uploadSiteFile(brief.id, file, kind);
      setSite((current) => (current ? { ...current, files: [...current.files, saved] } : current));
      input.value = "";
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove(fileId: string) {
    setError(null);
    try {
      await deleteSiteFile(brief.id, fileId);
      setSite((current) => (current ? { ...current, files: current.files.filter((f) => f.id !== fileId) } : current));
    } catch (err) {
      setError(messageOf(err));
    }
  }

  const hasLocation = site !== null && site.latitude !== null && site.longitude !== null;

  return (
    <section className="site-page">
      <div className="toolbar">
        <h2>Site map for {brief.clientName}</h2>
        <button type="button" className="secondary" onClick={onBack}>
          Back to briefs
        </button>
      </div>

      <BriefSummary brief={brief} />

      {error && <p className="error" role="alert">{error}</p>}

      <div className="card site-card">
        <h3>1. Location</h3>
        <form className="site-search" onSubmit={handleSearch}>
          <input
            type="text"
            aria-label="Place name"
            placeholder="Town, village or address"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" disabled={searching || query.trim().length < 2}>
            {searching ? "Searching…" : "Search"}
          </button>
        </form>

        {results.length > 0 && (
          <ul className="place-results">
            {results.map((place) => (
              <li key={`${place.latitude},${place.longitude}`}>
                <button type="button" className="secondary" onClick={() => void choosePlace(place)}>
                  {place.name}
                  {place.admin1 ? `, ${place.admin1}` : ""}
                  {place.country ? `, ${place.country}` : ""}
                </button>
              </li>
            ))}
          </ul>
        )}

        {hasLocation && site && (
          <p className="site-location">
            <strong>
              {site.placeName}
              {site.country ? `, ${site.country}` : ""}
            </strong>
            <span className="muted">
              {" "}
              · {site.latitude!.toFixed(4)}, {site.longitude!.toFixed(4)}
              {site.elevationM !== null ? ` · ${Math.round(site.elevationM)} m above sea level` : ""}
            </span>
          </p>
        )}
      </div>

      <div className="card site-card">
        <h3>2. What we already know</h3>
        {!hasLocation && <p className="muted">Choose a location to see what is known about it.</p>}
        {hasLocation && climateError && <p className="error">{climateError}</p>}
        {hasLocation && !climate && !climateError && <p className="muted">Loading weather history…</p>}
        {hasLocation && climate && (
          <>
            <dl className="site-facts">
              <div>
                <dt>USDA zone (estimate)</dt>
                <dd>{climate.usdaZoneEstimate ?? "No data"}</dd>
              </div>
              <div>
                <dt>Average coldest night</dt>
                <dd>{show(climate.averageColdestNightC, "°C")}</dd>
              </div>
              <div>
                <dt>Mean annual temperature</dt>
                <dd>{show(climate.meanAnnualTemperatureC, "°C")}</dd>
              </div>
              <div>
                <dt>Average annual rainfall</dt>
                <dd>{show(climate.averageAnnualPrecipitationMm, "mm")}</dd>
              </div>
            </dl>
            <p className="muted small">
              Based on {climate.yearsCounted} full years of weather records, {climate.fromYear} to {climate.toYear}.{" "}
              {climate.source}
            </p>
          </>
        )}
      </div>

      <div className="card site-card">
        <h3>3. Sketches and cadastral maps</h3>
        <p className="muted small">
          Upload a hand sketch, a cadastral extract or any site plan (PDF, PNG, JPEG or WebP, up to {MAX_MB} MB).
          These become the starting point for the site map.
        </p>

        <form className="site-upload" onSubmit={handleUpload}>
          <select aria-label="What the file is" value={kind} onChange={(e) => setKind(e.target.value as SiteFileKind)}>
            {(Object.keys(KIND_LABELS) as SiteFileKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
          <input type="file" name="file" accept={ACCEPT} aria-label="Choose a file" />
          <button type="submit" disabled={uploading}>
            {uploading ? "Uploading…" : "Upload"}
          </button>
        </form>

        {site && site.files.length === 0 && <p className="muted">No files yet.</p>}
        {site && site.files.length > 0 && (
          <ul className="file-list">
            {site.files.map((file) => (
              <li key={file.id}>
                <span>
                  <strong>{file.fileName}</strong>
                  <span className="muted"> · {KIND_LABELS[file.kind]} · {formatSize(file.sizeBytes)}</span>
                </span>
                <span className="file-actions">
                  <a href={siteFileUrl(brief.id, file.id)} target="_blank" rel="noreferrer">
                    Open
                  </a>
                  <button type="button" className="secondary" onClick={() => void handleRemove(file.id)}>
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
