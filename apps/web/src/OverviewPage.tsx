import { useEffect, useState } from "react";
import {
  completeBrief,
  getClimate,
  getRecommendations,
  getSite,
  getStyles,
  type Brief,
  type Site,
  type StyleRecommendation,
} from "./api";
import { BriefSummary } from "./BriefSummary";
import { displayName } from "./constants";
import { GARDEN_STYLE_GROUPS } from "./garden-styles";
import { describeScale } from "./ScaleInput";
import { StyleTileContent } from "./StyleTile";
import "./overview.css";
import "./style.css";

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
}

// Plain result of a slider: below 50% is the first word, above 50% the second.
function plainResult(value: number | null, low: string, high: string, middle: string): string {
  if (value === null) return "Not sure";
  if (value < 50) return `${low} (${value}%)`;
  if (value > 50) return `${high} (${value}%)`;
  return `${middle} (50%)`;
}

interface Props {
  brief: Brief;
  onBack: () => void;
  onOpenPlan: () => void;
  onCompleted: () => void;
}

// Step 4: the overview. The site in plain terms and the chosen styles, as they looked on the style step.
export function OverviewPage({ brief, onBack, onOpenPlan, onCompleted }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [styles, setStyles] = useState<string[]>([]);
  const [usdaZone, setUsdaZone] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<Map<string, StyleRecommendation>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    setLoading(true);
    getSite(brief.id)
      .then(async (loadedSite) => {
        setSite(loadedSite);
        const chosen = await getStyles(brief.id);
        setStyles(chosen);
        if (loadedSite.latitude !== null) {
          // The zone and leaf ratings are optional here: if the weather service is down, the page still shows.
          const [climate, list] = await Promise.all([
            getClimate(brief.id).catch(() => null),
            getRecommendations(brief.id, {
              soilTexture: loadedSite.soilTexture,
              vegetationDensity: loadedSite.vegetationDensity,
            }).catch(() => []),
          ]);
          setUsdaZone(climate?.usdaZoneEstimate ?? null);
          setRecommendations(new Map(list.map((item) => [item.style, item])));
        }
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => setLoading(false));
  }, [brief.id]);

  const hasLocation = site !== null && site.latitude !== null && site.longitude !== null;
  const location = hasLocation && site ? `${site.placeName}${site.country ? `, ${site.country}` : ""}` : undefined;
  const chosenGroups = GARDEN_STYLE_GROUPS.map((group) => ({
    ...group,
    styles: group.styles.filter((style) => styles.includes(style.name)),
  })).filter((group) => group.styles.length > 0);

  async function handleComplete() {
    setError(null);
    setCompleting(true);
    try {
      await completeBrief(brief.id);
      onCompleted();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setCompleting(false);
    }
  }

  return (
    <section className="overview-page">
      <div className="toolbar">
        <h2>Overview for {displayName(brief)}</h2>
        <button type="button" className="secondary" onClick={onBack}>
          Back to styles
        </button>
      </div>

      <BriefSummary brief={brief} location={location} />

      {error && <p className="error" role="alert">{error}</p>}

      <section className="card overview-card">
        <h3>Site</h3>
        <dl className="overview-facts">
          <div>
            <dt>Location</dt>
            <dd>{location ?? "Not chosen"}</dd>
          </div>
          <div>
            <dt>Height above sea level</dt>
            <dd>{site?.elevationM !== null && site?.elevationM !== undefined ? `${site.elevationM} m` : "No data"}</dd>
          </div>
          <div>
            <dt>USDA zone (estimate)</dt>
            <dd>{usdaZone ?? "No data"}</dd>
          </div>
          <div>
            <dt>Soil</dt>
            <dd>{plainResult(site?.soilTexture ?? null, "Sandy", "Clay", "Mixed")}</dd>
          </div>
          <div>
            <dt>Vegetation density</dt>
            <dd>{plainResult(site?.vegetationDensity ?? null, "Open", "Dense", "Medium")}</dd>
          </div>
          <div>
            <dt>Garden size</dt>
            <dd>{site?.gardenAreaM2 ? `${site.gardenAreaM2} m²` : "Not given"}</dd>
          </div>
        </dl>
      </section>

      <section className="card overview-card">
        <h3>Garden styles</h3>
        {!loading && chosenGroups.length === 0 && <p className="muted">No styles chosen yet.</p>}
        {chosenGroups.map((group) => (
          <div key={group.title} className="style-group overview-styles">
            <h4>{group.title}</h4>
            <div className="style-grid">
              {group.styles.map((style) => (
                <div key={style.name} className="style-option selected">
                  <StyleTileContent
                    name={style.name}
                    description={style.description}
                    rating={recommendations.get(style.name)}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <div className="actions">
        <button type="button" className="secondary" onClick={onOpenPlan}>
          Open plan
        </button>
        <button type="button" onClick={() => void handleComplete()} disabled={completing || loading}>
          {completing ? "Completing…" : "Complete project"}
        </button>
      </div>
    </section>
  );
}
