import { useEffect, useMemo, useState, type ReactNode } from "react";
import { getPlan, getSite, type Brief, type Plan, type Site } from "./api";
import { displayName } from "./constants";
import { PlanTopBar } from "./PlanTopBar";
import { SunPanel } from "./SunPanel";
import { areaSunHours } from "./sunHours";
import "./design.css";

interface Props {
  brief: Brief;
  onOpenSetup: () => void;
  onOpenPlan: () => void;
}

// Step 3. The planting design itself is still to come. For now it shows the direct sun each bed and patio gets.
export function DesignPage({ brief, onOpenSetup, onOpenPlan }: Props) {
  const [sunOpen, setSunOpen] = useState(false);
  const [site, setSite] = useState<Site | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getSite(brief.id), getPlan(brief.id)])
      .then(([loadedSite, loadedPlan]) => {
        if (!cancelled) {
          setSite(loadedSite);
          setPlan(loadedPlan);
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

  let content: ReactNode;
  if (error) {
    content = <p role="alert">{error}</p>;
  } else if (!site || !plan) {
    content = <p>Loading…</p>;
  } else if (site.latitude == null || site.longitude == null) {
    content = <p className="design-note">Add the site's location in Setup to see the sun on each bed.</p>;
  } else if (!plan.metresPerPixel) {
    content = <p className="design-note">Set the scale on the plan to see the sun on each bed.</p>;
  } else if (!rows || rows.length === 0) {
    content = <p className="design-note">Draw beds or patios on the plan to see the sun on each one.</p>;
  } else {
    content = (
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
