import { useEffect, useState } from "react";
import { getSite, getStyles, saveStyles, type Brief, type Site } from "./api";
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
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => setLoading(false));
  }, [brief.id]);

  // Adding is blocked at the limit; removing is always allowed.
  function toggle(name: string) {
    setSaved(false);
    setSelected((current) => {
      if (current.includes(name)) return current.filter((style) => style !== name);
      return current.length >= MAX_GARDEN_STYLES ? current : [...current, name];
    });
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      setSelected(await saveStyles(brief.id, selected));
      setSaved(true);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  // Next step saves the styles, then opens the overview.
  async function handleNext() {
    setError(null);
    setSaving(true);
    try {
      setSelected(await saveStyles(brief.id, selected));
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

      <p className="muted">
        Choose up to {MAX_GARDEN_STYLES} styles. Selected: {selected.length} of {MAX_GARDEN_STYLES}.
      </p>

      {GARDEN_STYLE_GROUPS.map((group) => (
        <section key={group.title} className="card style-group">
          <h3>{group.title}</h3>
          <div className="style-grid">
            {group.styles.map((style) => {
              const on = selected.includes(style.name);
              return (
                <button
                  type="button"
                  key={style.name}
                  className={`style-option ${on ? "selected" : ""}`}
                  aria-pressed={on}
                  disabled={loading || (!on && atLimit)}
                  onClick={() => toggle(style.name)}
                >
                  <strong>{style.name}</strong>
                  <span>{style.description}</span>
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
