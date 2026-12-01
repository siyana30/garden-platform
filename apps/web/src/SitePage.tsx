import { useEffect, useState, type FormEvent } from "react";
import {
  deleteSiteFile,
  getClimate,
  getSite,
  saveGardenArea,
  saveSite,
  saveSitePlot,
  siteFileUrl,
  uploadSiteFile,
  type Brief,
  type Climate,
  type PlaceResult,
  type Site,
  type ScaleValue,
  type SiteFileKind,
} from "./api";
import { BriefSummary } from "./BriefSummary";
import { displayName } from "./constants";
import { LocationMap } from "./LocationMap";
import { PlaceSearch } from "./PlaceSearch";
import { ScaleInput } from "./ScaleInput";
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

// The climate figures as cards: label, value and a short note where one helps.
// "big" tiles are the two headline figures; the rest are the smaller tiles beneath them.
function siteFacts(
  c: Climate,
  elevationM: number | null,
): { label: string; value: string; note?: string; big?: boolean }[] {
  const dryRecord =
    c.longestDrySpellDays !== null && c.longestDrySpellYear !== null
      ? `Record: ${c.longestDrySpellDays} days without rain, in ${c.longestDrySpellYear}`
      : undefined;
  return [
    { label: "Height above sea level", value: show(elevationM, "m"), big: true },
    { label: "USDA zone (estimate)", value: c.usdaZoneEstimate ?? "No data", big: true },
    { label: "Average coldest night", value: show(c.averageColdestNightC, "°C") },
    { label: "Mean annual temperature", value: show(c.meanAnnualTemperatureC, "°C") },
    { label: "Average annual rainfall", value: show(c.averageAnnualPrecipitationMm, "mm") },
    { label: "Typical longest dry spell", value: show(c.averageLongestDrySpellDays, "days"), note: dryRecord },
    {
      label: "Summer rainfall (June to August)",
      value: show(c.averageSummerRainMm, "mm"),
      note: c.summerRainSharePct !== null ? `${c.summerRainSharePct}% of the year's rain` : undefined,
    },
    {
      label: "Summer plant water loss",
      value: show(c.averageSummerEvaporationMm, "mm"),
      note:
        c.averageSummerWaterDeficitMm !== null ? `${c.averageSummerWaterDeficitMm} mm not covered by rain` : undefined,
    },
    { label: "Days above 30 °C", value: show(c.averageHotDaysPerYear, "a year") },
    {
      label: "Highest recorded temperature",
      value: show(c.highestTemperatureC, "°C"),
      note: c.highestTemperatureDate ? `On ${c.highestTemperatureDate}` : undefined,
    },
    { label: "Last spring frost", value: c.typicalLastSpringFrost ?? "No data" },
    { label: "First autumn frost", value: c.typicalFirstAutumnFrost ?? "No data" },
    { label: "Frost-free days", value: show(c.averageFrostFreeDays, "days") },
    { label: "Sunshine", value: show(c.averageSunshineHoursPerYear, "hours a year") },
  ];
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface Props {
  brief: Brief;
  onBack: () => void;
  onNext: () => void;
}

// Step 2: find the place, see what is already known about it, and add sketches or cadastral maps.
export function SitePage({ brief, onBack, onNext }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [climate, setClimate] = useState<Climate | null>(null);
  const [climateError, setClimateError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<SiteFileKind>("sketch");
  const [uploading, setUploading] = useState(false);
  const [areaInput, setAreaInput] = useState("");
  const [soil, setSoil] = useState<ScaleValue>(null);
  const [density, setDensity] = useState<ScaleValue>(null);
  const [plotLoaded, setPlotLoaded] = useState(false);
  const [areaSaved, setAreaSaved] = useState(false);
  const [savingArea, setSavingArea] = useState(false);

  async function loadClimate() {
    setClimateError(null);
    try {
      setClimate(await getClimate(brief.id));
    } catch (err) {
      setClimate(null);
      setClimateError(messageOf(err));
    }
  }

  // The soil and density sliders save as they move, after a short pause. Not before the site has loaded,
  // so an empty first render can never overwrite the saved values.
  useEffect(() => {
    if (!plotLoaded) return;
    const timer = window.setTimeout(() => {
      saveSitePlot(brief.id, { soilTexture: soil, vegetationDensity: density }).catch((err) =>
        setError(messageOf(err)),
      );
    }, 400);
    return () => window.clearTimeout(timer);
  }, [brief.id, plotLoaded, soil, density]);

  // The garden size is saved on its own, with its own button.
  async function handleSaveArea() {
    setError(null);
    setSavingArea(true);
    try {
      const trimmed = areaInput.trim();
      const saved = await saveGardenArea(brief.id, trimmed === "" ? null : Number(trimmed));
      setSite(saved);
      setAreaInput(saved.gardenAreaM2 === null ? "" : String(saved.gardenAreaM2));
      setAreaSaved(true);
    } catch (err) {
      setAreaSaved(false);
      setError(messageOf(err));
    } finally {
      setSavingArea(false);
    }
  }

  useEffect(() => {
    getSite(brief.id)
      .then((loaded) => {
        setSite(loaded);
        setAreaInput(loaded.gardenAreaM2 === null ? "" : String(loaded.gardenAreaM2));
        setSoil(loaded.soilTexture);
        setDensity(loaded.vegetationDensity);
        setPlotLoaded(true);
        if (loaded.latitude !== null) void loadClimate();
      })
      .catch((err) => setError(messageOf(err)));
    // loadClimate reads brief.id, which is the only input that changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief.id]);

  // A suggestion was picked: save it, then the map zooms to it and the climate loads.
  async function choosePlace(place: PlaceResult) {
    setError(null);
    try {
      const saved = await saveSite(brief.id, place);
      setSite(saved);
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

  // Next step saves the location again, then opens the style step. A location must be chosen first.
  async function handleNext() {
    if (!site || !hasLocation) {
      setError("Choose a location before moving on.");
      return;
    }
    setError(null);
    try {
      const saved = await saveSite(brief.id, {
        name: site.placeName,
        country: site.country,
        latitude: site.latitude!,
        longitude: site.longitude!,
        elevation: site.elevationM,
      });
      setSite(saved);
      onNext();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <section className="site-page">
      <div className="toolbar">
        <h2>Site map for {displayName(brief)}</h2>
        <button type="button" className="secondary" onClick={onBack}>
          Back to briefs
        </button>
      </div>

      <BriefSummary brief={brief} />

      {error && <p className="error" role="alert">{error}</p>}

      <div className="card site-card">
        <h3>1. Location</h3>
        <div className="map-stage">
          <LocationMap
            latitude={hasLocation && site ? site.latitude : null}
            longitude={hasLocation && site ? site.longitude : null}
            label={site?.placeName ?? ""}
          />
          <div className="map-search">
            <PlaceSearch onSelect={(place) => void choosePlace(place)} />
          </div>
        </div>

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

        {hasLocation && (
          <div className="site-known">
            <h4>What we already know</h4>
            {climateError && <p className="error">{climateError}</p>}
            {!climate && !climateError && <p className="muted">Loading weather history…</p>}
            {climate && (
              <>
                <dl className="site-facts">
                  {siteFacts(climate, site?.elevationM ?? null).map((fact) => (
                    <div key={fact.label} className={fact.big ? "fact-big" : undefined}>
                      <dt>{fact.label}</dt>
                      <dd>{fact.value}</dd>
                      {fact.note && <p className="fact-note">{fact.note}</p>}
                    </div>
                  ))}
                </dl>
                <p className="muted small">
                  Based on {climate.yearsCounted} full years of weather records, {climate.fromYear} to {climate.toYear}.{" "}
                  {climate.source} Height from Copernicus DEM. Data from{" "}
                  <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
                    Open-Meteo
                  </a>{" "}
                  (CC BY 4.0).
                </p>
              </>
            )}

            <h4>Soil and vegetation</h4>
            <div className="site-plot">
              <ScaleInput
                label="Soil"
                low="Sandy"
                high="Clay"
                unit="clay"
                value={soil}
                disabled={!plotLoaded}
                onChange={setSoil}
              />
              <ScaleInput
                label="Vegetation density"
                low="Open"
                high="Dense"
                unit="dense"
                value={density}
                disabled={!plotLoaded}
                onChange={setDensity}
              />
            </div>
          </div>
        )}
      </div>

      <div className="card site-card">
        <h3>2. Sketches and cadastral maps</h3>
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

          <h4>Garden size</h4>
          <p className="muted small">
            The total area of the garden we will design, in square metres. It shows how big the whole space is.
          </p>
          <div className="site-area">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="e.g. 450"
              aria-label="Garden area in square metres"
              value={areaInput}
              onChange={(event) => {
                setAreaInput(event.target.value);
                setAreaSaved(false);
              }}
            />
            <span className="muted">m²</span>
            <button type="button" className="secondary" onClick={() => void handleSaveArea()} disabled={savingArea || !hasLocation}>
              {savingArea ? "Saving…" : "Save size"}
            </button>
            {areaSaved && <span className="muted">Saved</span>}
          </div>
          {!hasLocation && <p className="muted small">Choose the location first.</p>}
      </div>
      <div className="actions">
        <button type="button" onClick={() => void handleNext()}>
          Next step: Style →
        </button>
      </div>
    </section>
  );
}
