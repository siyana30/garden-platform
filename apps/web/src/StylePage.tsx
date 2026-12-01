import { useEffect, useState } from "react";
import {
  getRecommendations,
  getSite,
  getStyles,
  saveSitePlot,
  saveStyles,
  type Brief,
  type ScaleValue,
  type Site,
  type StyleRecommendation,
} from "./api";
import { BriefSummary } from "./BriefSummary";
import { GARDEN_STYLE_GROUPS, MAX_GARDEN_STYLES } from "./garden-styles";
import "./style.css";

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
}

interface Props {
  brief: Brief;
  onBack: () => void;
  onNext: () => void;
}

// Step 3: choose up to five garden styles for the client. The brief and location stay at the top.
export function StylePage({ brief, onBack, onNext }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [soil, setSoil] = useState<ScaleValue>(null);
  const [density, setDensity] = useState<ScaleValue>(null);
  const [recommendations, setRecommendations] = useState<Map<string, StyleRecommendation> | null>(null);
  const [recommendationError, setRecommendationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([getSite(brief.id), getStyles(brief.id)])
      .then(([loadedSite, styles]) => {
        setSite(loadedSite);
        setSelected(styles);
        setSoil(loadedSite.soilTexture);
        setDensity(loadedSite.vegetationDensity);
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => setLoading(false));
  }, [brief.id]);

  const hasLocation = site !== null && site.latitude !== null;

  // Recommendations refresh as the plot scales move. A short pause stops a request on every click.
  useEffect(() => {
    if (!hasLocation) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      getRecommendations(brief.id, { soilTexture: soil, vegetationDensity: density })
        .then((list) => {
          if (cancelled) return;
          setRecommendations(new Map(list.map((item) => [item.style, item])));
          setRecommendationError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setRecommendations(null);
          setRecommendationError(messageOf(err));
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [brief.id, hasLocation, soil, density]);

  // Adding is blocked at the limit; removing is always allowed.
  function toggle(name: string) {
    setSaved(false);
    setSelected((current) => {
      if (current.includes(name)) return current.filter((style) => style !== name);
      return current.length >= MAX_GARDEN_STYLES ? current : [...current, name];
    });
  }

  function changeScale(setter: (value: ScaleValue) => void, value: ScaleValue) {
    setSaved(false);
    setter(value);
  }

  // Saves the plot scales and the chosen styles together.
  async function saveAll(): Promise<string[]> {
    if (site) {
      await saveSitePlot(brief.id, { soilTexture: soil, vegetationDensity: density });
    }
    return saveStyles(brief.id, selected);
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      setSelected(await saveAll());
      setSaved(true);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  // Next step saves everything, then opens the overview.
  async function handleNext() {
    setError(null);
    setSaving(true);
    try {
      setSelected(await saveAll());
      onNext();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  const location =
    site && site.latitude !== null ? `${site.placeName}${site.country ? `, ${site.country}` : ""}` : undefined;
  const atLimit = selected.length >= MAX_GARDEN_STYLES;

  return (
    <section className="style-page">
      <div className="toolbar">
        <h2>Style for {brief.clientName}</h2>
        <button type="button" className="secondary" onClick={onBack}>
          Back to site map
        </button>
      </div>

      <BriefSummary brief={brief} location={location} />

      {error && <p className="error" role="alert">{error}</p>}

      <section className="card plot-card" aria-label="Location conditions">
        <h3>Location{location ? `: ${location}` : ""}</h3>
        <p className="muted small">What the site itself is like. This shapes which styles suit it.</p>
        <ScaleInput
          label="Soil"
          low="Sandy"
          high="Clay"
          unit="clay"
          value={soil}
          disabled={loading}
          onChange={(value) => changeScale(setSoil, value)}
        />
        <ScaleInput
          label="Vegetation density"
          low="Open"
          high="Dense"
          unit="dense"
          value={density}
          disabled={loading}
          onChange={(value) => changeScale(setDensity, value)}
        />
      </section>

      <p className="muted">
        Choose up to {MAX_GARDEN_STYLES} styles. Selected: {selected.length} of {MAX_GARDEN_STYLES}.
      </p>
      {!hasLocation && !loading && (
        <p className="muted">Choose the location on the site map to see leaf ratings.</p>
      )}
      {hasLocation && recommendationError && (
        <p className="muted" role="status">Leaf ratings are not available right now. {recommendationError}</p>
      )}

      {GARDEN_STYLE_GROUPS.map((group) => (
        <section key={group.title} className="card style-group">
          <h3>{group.title}</h3>
          <div className="style-grid">
            {group.styles.map((style) => {
              const on = selected.includes(style.name);
              const rating = recommendations?.get(style.name);
              return (
                <button
                  type="button"
                  key={style.name}
                  className={`style-option ${on ? "selected" : ""}`}
                  aria-pressed={on}
                  disabled={loading || (!on && atLimit)}
                  onClick={() => toggle(style.name)}
                >
                  {rating && <LeafRating value={rating.leaves} />}
                  <strong>{style.name}</strong>
                  <span>{style.description}</span>
                  {rating && rating.tags.length > 0 && (
                    <span className="style-tags">
                      {rating.tags.map((tag) => (
                        <span key={tag} className="style-tag">{tag}</span>
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <div className="actions">
        {saved && <span className="muted">Saved</span>}
        <button type="button" className="secondary" onClick={() => void handleSave()} disabled={loading || saving}>
          {saving ? "Saving…" : "Save styles"}
        </button>
        <button type="button" onClick={() => void handleNext()} disabled={loading || saving}>
          Next step: Overview map →
        </button>
      </div>
    </section>
  );
}

// A slider from 0% to 100%, with "Not sure" (null). Unanswered counts as not sure.
function ScaleInput({
  label,
  low,
  high,
  unit,
  value,
  disabled,
  onChange,
}: {
  label: string;
  low: string;
  high: string;
  unit: string;
  value: ScaleValue;
  disabled: boolean;
  onChange: (value: ScaleValue) => void;
}) {
  return (
    <div className="scale">
      <div className="scale-head">
        <strong>{label}</strong>
        <span className="scale-value">{value === null ? "Not sure" : `${value}% ${unit}`}</span>
      </div>
      <div className="scale-slider">
        <span className="scale-end">{low}</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value ?? 50}
          disabled={disabled}
          aria-label={`${label}: ${low} to ${high}`}
          aria-valuetext={value === null ? "Not sure" : `${value}% ${unit}`}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="scale-end">{high}</span>
      </div>
      <button
        type="button"
        className={`scale-unsure ${value === null ? "selected" : ""}`}
        aria-pressed={value === null}
        disabled={disabled}
        onClick={() => onChange(null)}
      >
        Not sure
      </button>
    </div>
  );
}

// Six leaves, filled up to the rating. Decorative: the number is not read out.
function LeafRating({ value }: { value: number }) {
  return (
    <span className="leaf-rating" aria-hidden="true">
      {[1, 2, 3, 4, 5, 6].map((slot) => (
        <svg key={slot} viewBox="0 0 24 24" className={slot <= value ? "leaf on" : "leaf"}>
          <path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16z" />
        </svg>
      ))}
    </span>
  );
}
