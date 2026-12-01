import { useEffect, useState } from "react";
import { getSite, getStyles, type Brief, type Site } from "./api";
import { BriefSummary } from "./BriefSummary";
import { LocationMap } from "./LocationMap";
import "./overview.css";

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
}

interface Props {
  brief: Brief;
  onBack: () => void;
}

// Step 4: the overview. Brief, location and chosen styles together, before the project is created.
export function OverviewPage({ brief, onBack }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [styles, setStyles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([getSite(brief.id), getStyles(brief.id)])
      .then(([loadedSite, chosen]) => {
        setSite(loadedSite);
        setStyles(chosen);
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => setLoading(false));
  }, [brief.id]);

  const hasLocation = site !== null && site.latitude !== null && site.longitude !== null;
  const location = hasLocation && site ? `${site.placeName}${site.country ? `, ${site.country}` : ""}` : undefined;

  return (
    <section className="overview-page">
      <div className="toolbar">
        <h2>Overview for {brief.clientName}</h2>
        <button type="button" className="secondary" onClick={onBack}>
          Back to styles
        </button>
      </div>

      <BriefSummary brief={brief} location={location} />

      {error && <p className="error" role="alert">{error}</p>}

      <section className="card overview-card">
        <h3>Location</h3>
        <div className="map-stage">
          <LocationMap
            latitude={hasLocation && site ? site.latitude : null}
            longitude={hasLocation && site ? site.longitude : null}
            label={site?.placeName ?? ""}
          />
        </div>
        {!loading && !hasLocation && <p className="muted">No location chosen yet.</p>}
      </section>

      <section className="card overview-card">
        <h3>Garden styles</h3>
        {!loading && styles.length === 0 && <p className="muted">No styles chosen yet.</p>}
        {styles.length > 0 && (
          <div className="summary-chips">
            {styles.map((style) => (
              <span key={style} className="summary-chip">
                {style}
              </span>
            ))}
          </div>
        )}
      </section>

      <p className="muted small">Creating the project and opening the design tool is the next step.</p>
    </section>
  );
}
