import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  getClimate,
  getPlantOptions,
  getPlan,
  getSite,
  getStyles,
  savePlanShapes,
  type Brief,
  type PlantOption,
  type Plan,
  type Site,
} from "./api";
import { displayName } from "./constants";
import { shapePath } from "./PlanPage";
import { PlanTopBar } from "./PlanTopBar";
import { SunPanel } from "./SunPanel";
import { suggestLayout, type Layout } from "./layoutSuggestions";
import { areaSunHours } from "./sunHours";
import "./design.css";

const LIGHT_LABELS = { full: "Full sun", part: "Part sun", shade: "Shade" } as const;

// Six or more sunny hours a day is full sun, three or more is part sun, and less is shade.
function lightOf(hours: number): keyof typeof LIGHT_LABELS {
  return hours >= 6 ? "full" : hours >= 3 ? "part" : "shade";
}

interface Props {
  brief: Brief;
  onOpenSetup: () => void;
  onOpenPlan: () => void;
}

// Step 3. Shows the direct sun each bed and patio gets, and suggests beds and paths for the empty part of the plot.
export function DesignPage({ brief, onOpenSetup, onOpenPlan }: Props) {
  const [sunOpen, setSunOpen] = useState(false);
  const [site, setSite] = useState<Site | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [styles, setStyles] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getSite(brief.id), getPlan(brief.id), getStyles(brief.id)])
      .then(([loadedSite, loadedPlan, loadedStyles]) => {
        if (!cancelled) {
          setSite(loadedSite);
          setPlan(loadedPlan);
          setStyles(loadedStyles);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the plan.");
      });
    return () => {
      cancelled = true;
    };
  }, [brief.id]);

  const rows = useMemo(() => {
    if (!site || !plan || site.latitude == null || site.longitude == null || !plan.metresPerPixel) return null;
    return areaSunHours(
      plan.shapes,
      { latitude: site.latitude, longitude: site.longitude },
      new Date().getFullYear(),
      plan.northDeg ?? 0,
      plan.metresPerPixel,
    );
  }, [site, plan]);

  // Plants for each light level, fetched once for the site's zone.
  const [plantsByLight, setPlantsByLight] = useState<Record<string, PlantOption[]> | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    // The zone comes from the site's climate. Without it the plant list stays hidden.
    getClimate(brief.id)
      .then((climate) => {
        if (!cancelled) setZone(climate.usdaZoneEstimate);
      })
      .catch(() => {
        if (!cancelled) setZone(null);
      });
    return () => {
      cancelled = true;
    };
  }, [brief.id]);
  useEffect(() => {
    if (!zone) return;
    let cancelled = false;
    Promise.all((["full", "part", "shade"] as const).map((area) => getPlantOptions(brief.id, zone, area)))
      .then(([full, part, shade]) => {
        if (!cancelled) setPlantsByLight({ full, part, shade });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the plants.");
      });
    return () => {
      cancelled = true;
    };
  }, [brief.id, zone]);

  function suggest() {
    if (!plan || !plan.metresPerPixel) return;
    const result = suggestLayout(plan.shapes, styles, plan.metresPerPixel);
    if (!result) {
      setLayout(null);
      setSuggestNote(
        styles.length === 0
          ? "Choose a style in Setup first."
          : "Trace the boundary on the plan first.",
      );
      return;
    }
    setLayout(result);
    setSuggestNote(
      result.shapes.length === 0
        ? "No space is free for beds on this plot."
        : result.hasEntrance
          ? null
          : "No entrance on the plan, so no paths are suggested. Add one on the plan.",
    );
  }

  // Saves the suggestions with the shapes already on the plan. The plan is saved as one list.
  async function addToPlan() {
    if (!plan || !layout) return;
    setAdding(true);
    try {
      const existing = plan.shapes.map((s) => ({
        kind: s.kind,
        label: s.label,
        points: s.points,
        radiusM: s.radiusM,
        smooth: s.smooth,
        circle: s.circle,
        colour: s.colour,
        heightM: s.heightM,
        light: s.light,
        widthM: s.widthM,
      }));
      const added = layout.shapes.map((s) => ({
        kind: s.kind,
        label: s.label,
        points: s.points,
        radiusM: null,
        smooth: s.smooth,
        circle: false,
        colour: null,
        heightM: null,
        light: null,
        widthM: s.widthM,
      }));
      const saved = await savePlanShapes(brief.id, [...existing, ...added]);
      setPlan(saved);
      setLayout(null);
      setSuggestNote(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the suggestions to the plan.");
    } finally {
      setAdding(false);
    }
  }

  let content: ReactNode;
  if (error) {
    content = <p role="alert">{error}</p>;
  } else if (!site || !plan) {
    content = <p>Loading…</p>;
  } else if (site.latitude == null || site.longitude == null) {
    content = <p className="design-note">Add the site's location in Setup to see the sun on each bed.</p>;
  } else if (!plan.metresPerPixel) {
    content = <p className="design-note">Set the scale on the plan to see the sun on each bed.</p>;
  } else {
    const width = plan.canvasWidth ?? 1000;
    const height = plan.canvasHeight ?? 700;
    const mpp = plan.metresPerPixel;
    content = (
      <>
        {rows && rows.length > 0 ? (
          <section className="design-section">
            <h2>Direct sun by area</h2>
            <table className="design-table">
              <thead>
                <tr>
                  <th scope="col">Area</th>
                  <th scope="col">Type</th>
                  <th scope="col">Sun hours per day, March to October</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.label}</td>
                    <td>{row.kind === "bed" ? "Bed" : "Patio"}</td>
                    <td>{(Math.round(row.hours * 2) / 2).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <p className="design-note">Draw beds or patios on the plan to see the sun on each one.</p>
        )}

        {rows && rows.length > 0 && zone && (
          <section className="design-section">
            <h2>Plants for each area</h2>
            {plantsByLight ? (
              <table className="design-table">
                <thead>
                  <tr>
                    <th scope="col">Area</th>
                    <th scope="col">Light</th>
                    <th scope="col">Plants that suit it</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const light = lightOf(row.hours);
                    const options = plantsByLight[light];
                    return (
                      <tr key={row.id}>
                        <td>{row.label}</td>
                        <td>{LIGHT_LABELS[light]}</td>
                        <td>
                          {options.length === 0
                            ? "None in the catalogue for this zone and light."
                            : `${options.length} plants: ${options
                                .slice(0, 8)
                                .map((p) => p.commonName || p.scientificName)
                                .join(", ")}${options.length > 8 ? " and more" : ""}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="design-note">Loading plants…</p>
            )}
          </section>
        )}

        <section className="design-section">
          <h2>Suggested beds and paths</h2>
          <div className="design-controls">
            <button type="button" onClick={suggest}>
              Suggest beds and paths
            </button>
            {layout && layout.shapes.length > 0 && (
              <>
                <button type="button" onClick={() => void addToPlan()} disabled={adding}>
                  {adding ? "Adding…" : "Add to plan"}
                </button>
                <button type="button" className="secondary" onClick={() => setLayout(null)} disabled={adding}>
                  Discard
                </button>
              </>
            )}
          </div>
          {suggestNote && <p className="design-note">{suggestNote}</p>}
          {layout && (
            <svg className="design-canvas" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Suggested beds and paths">
              <rect width={width} height={height} fill="#f7f5ee" />
              {plan.shapes.map((shape) =>
                shape.kind === "tree" || shape.circle || shape.kind === "entrance" ? (
                  <circle
                    key={shape.id}
                    cx={shape.points[0][0]}
                    cy={shape.points[0][1]}
                    r={shape.kind === "entrance" ? 1 / mpp : (shape.radiusM ?? 1.5) / mpp}
                    fill="#cfd8c8"
                    stroke="#6b7a68"
                    strokeWidth={2}
                  />
                ) : shape.kind === "path" ? (
                  <path
                    key={shape.id}
                    d={shapePath(shape.points, shape.smooth, false)}
                    fill="none"
                    stroke="#d8cbb0"
                    strokeWidth={shape.widthM ? shape.widthM / mpp : 4}
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    key={shape.id}
                    d={shapePath(shape.points, shape.smooth, true)}
                    fill={shape.kind === "boundary" ? "none" : "#e3ded0"}
                    stroke={shape.kind === "boundary" ? "#3b4a3e" : "#8c8576"}
                    strokeWidth={3}
                  />
                ),
              )}
              {layout.shapes.map((shape, i) =>
                shape.kind === "path" ? (
                  <path
                    key={`s-${i}`}
                    d={shapePath(shape.points, shape.smooth, false)}
                    fill="none"
                    stroke="#b99f6b"
                    strokeWidth={(shape.widthM ?? 1.2) / mpp}
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    key={`s-${i}`}
                    d={shapePath(shape.points, shape.smooth, true)}
                    fill="rgba(122, 165, 110, 0.45)"
                    stroke="#4f6b4a"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                ),
              )}
            </svg>
          )}
        </section>
      </>
    );
  }

  return (
    <>
      <PlanTopBar
        title={displayName(brief)}
        current={3}
        onOpenSetup={onOpenSetup}
        onOpenPlan={onOpenPlan}
        onShowSun={() => setSunOpen(true)}
      />
      <main className="design-page">{content}</main>
      {sunOpen && <SunPanel brief={brief} onClose={() => setSunOpen(false)} />}
    </>
  );
}
