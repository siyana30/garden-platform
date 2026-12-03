import { useEffect, useMemo, useState, type ReactNode } from "react";
import { getPlan, getSite, type Brief, type Plan, type PlanShape, type Site } from "./api";
import { shapePath } from "./PlanPage";
import { areaSunHours } from "./sunHours";
import { sunPosition, type SunPosition } from "./sun";
import "./design.css";

interface Props {
  brief: Brief;
  onClose: () => void;
}

const RAD = Math.PI / 180;
// Shadow sweep steps: copies of the footprint slid along the shadow, so the whole shadow is filled.
const SHADOW_STEPS = 8;
// A very low sun would cast endless shadows. Shadows are cut off at this length, in metres.
const MAX_SHADOW_M = 60;
const DIRECTIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

function todayIso(): string {
  return new Date().toLocaleDateString("en-CA");
}

function clockText(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function compassWord(azimuth: number): string {
  return DIRECTIONS[Math.round(azimuth / 45) % 8];
}

function ShapeMark({ shape, mpp, unit }: { shape: PlanShape; mpp: number | null; unit: number }) {
  const radius = shape.radiusM && mpp ? shape.radiusM / mpp : 2 * unit;
  if (shape.kind === "entrance") {
    return <circle cx={shape.points[0][0]} cy={shape.points[0][1]} r={unit} fill="#ffffff" stroke="#3b4a3e" strokeWidth={unit * 0.15} />;
  }
  if (shape.kind === "path") {
    const width = shape.widthM && mpp ? shape.widthM / mpp : unit * 0.6;
    return (
      <path
        d={shapePath(shape.points, shape.smooth, false)}
        fill="none"
        stroke="#cdbb93"
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  if (shape.kind === "tree" || shape.circle) {
    return (
      <circle
        cx={shape.points[0][0]}
        cy={shape.points[0][1]}
        r={radius}
        fill={shape.kind === "tree" ? "#8fb386" : "#e6e0cf"}
        stroke="#4f6b4a"
        strokeWidth={unit * 0.12}
      />
    );
  }
  return (
    <path
      d={shapePath(shape.points, shape.smooth, true)}
      fill={shape.kind === "patio" ? "#e6dcc8" : "#e6e0cf"}
      stroke="#6b6558"
      strokeWidth={unit * 0.12}
    />
  );
}

// The shadow a shape casts. Solid objects give a full shadow, canopy a light dappled one, open ones none.
function ShadowOf({
  shape,
  mpp,
  unit,
  sun,
  northDeg,
}: {
  shape: PlanShape;
  mpp: number;
  unit: number;
  sun: SunPosition;
  northDeg: number;
}) {
  if (shape.heightM == null || shape.kind === "path" || shape.kind === "entrance") return null;
  const opacity = shape.light === "open" ? 0 : shape.light === "canopy" ? 0.2 : 0.4;
  if (!opacity) return null;

  const lengthM = Math.min(shape.heightM / Math.tan(sun.altitude * RAD), MAX_SHADOW_M);
  const length = lengthM / mpp;
  // The shadow falls away from the sun. Sketch angles are measured clockwise from the top of the sketch.
  const angle = (sun.azimuth + 180 - northDeg) * RAD;
  const dx = Math.sin(angle) * length;
  const dy = -Math.cos(angle) * length;
  const round = shape.kind === "tree" || shape.circle;
  const radius = shape.radiusM && mpp ? shape.radiusM / mpp : 2 * unit;

  const copies: ReactNode[] = [];
  for (let i = 0; i <= SHADOW_STEPS; i++) {
    const t = i / SHADOW_STEPS;
    if (round) {
      copies.push(
        <circle key={i} cx={shape.points[0][0] + dx * t} cy={shape.points[0][1] + dy * t} r={radius} />,
      );
    } else {
      const moved = shape.points.map(([x, y]) => [x + dx * t, y + dy * t] as [number, number]);
      copies.push(<path key={i} d={shapePath(moved, shape.smooth, true)} />);
    }
  }
  return (
    <g opacity={opacity} fill="#1d2a1f">
      {copies}
    </g>
  );
}

// The sun and shadow view, shown over the plan or the design step from the top bar.
export function SunPanel({ brief, onClose }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso);
  const [hour, setHour] = useState(12);
  const [playing, setPlaying] = useState(false);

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

  // Play runs through the daylight hours and starts again at five in the morning.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setHour((h) => (h >= 21 ? 5 : h + 0.25)), 200);
    return () => window.clearInterval(timer);
  }, [playing]);

  const sun = useMemo(
    () =>
      site && site.latitude != null && site.longitude != null
        ? sunPosition(site.latitude, site.longitude, date, hour)
        : null,
    [site, date, hour],
  );

  // Direct sun for each bed and patio, averaged over March to October.
  const sunRows = useMemo(() => {
    if (!site || !plan || site.latitude == null || site.longitude == null || !plan.metresPerPixel) return null;
    return areaSunHours(
      plan.shapes,
      { latitude: site.latitude, longitude: site.longitude },
      new Date().getFullYear(),
      plan.northDeg ?? 0,
      plan.metresPerPixel,
    );
  }, [site, plan]);

  let body: ReactNode;
  if (error) {
    body = <p role="alert">{error}</p>;
  } else if (!site || !plan) {
    body = <p>Loading…</p>;
  } else if (site.latitude == null || site.longitude == null) {
    body = <p className="design-note">Add the site's location in Setup to see where the sun is.</p>;
  } else {
    const width = plan.canvasWidth ?? 1000;
    const height = plan.canvasHeight ?? 700;
    const unit = width / 150;
    const northDeg = plan.northDeg ?? 0;
    const mpp = plan.metresPerPixel;
    const sunUp = sun !== null && sun.altitude > 0;

    body = (
      <>
        <div className="design-controls">
          <label>
            Date <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button type="button" onClick={() => setPlaying((p) => !p)}>
            {playing ? "Pause" : "Play the day"}
          </button>
          <label className="design-time">
            Time <output>{clockText(hour)}</output>
            <input
              type="range"
              min={0}
              max={24}
              step={0.25}
              value={hour}
              onChange={(e) => {
                setPlaying(false);
                setHour(Number(e.target.value));
              }}
            />
          </label>
        </div>

        <p className="design-readout">
          {sunUp && sun
            ? `Sun ${Math.round(sun.altitude)}° up, in the ${compassWord(sun.azimuth)} (${Math.round(sun.azimuth)}°).`
            : "The sun is below the horizon at this time."}
        </p>
        {!mpp && <p className="design-note">Set the scale on the plan to see shadow lengths.</p>}
        {plan.northDeg == null && (
          <p className="design-note">North is not set on the plan, so the sun is drawn as if north were up.</p>
        )}

        <svg className="design-canvas" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Plan with shadows at the chosen time">
          <rect width={width} height={height} fill="#f7f5ee" />
          {plan.shapes.map((shape) => (
            <ShapeMark key={shape.id} shape={shape} mpp={mpp} unit={unit} />
          ))}
          {sunUp && sun && mpp &&
            plan.shapes.map((shape) => (
              <ShadowOf key={`shadow-${shape.id}`} shape={shape} mpp={mpp} unit={unit} sun={sun} northDeg={northDeg} />
            ))}
          <g transform={`translate(${width - unit * 9} ${unit * 9})`}>
            <circle r={unit * 5} fill="rgba(255,255,255,0.85)" stroke="#3b4a3e" strokeWidth={unit * 0.12} />
            <g transform={`rotate(${-northDeg})`}>
              <text y={-unit * 6.5} textAnchor="middle" fontSize={unit * 1.6} fill="#3b4a3e">
                N
              </text>
            </g>
            {sunUp && sun && (
              <g transform={`rotate(${sun.azimuth - northDeg})`}>
                <circle cx={0} cy={-unit * 5 * (1 - sun.altitude / 90)} r={unit * 0.9} fill="#f2b233" />
              </g>
            )}
          </g>
        </svg>
        {sunRows && sunRows.length > 0 && (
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
                {sunRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.label}</td>
                    <td>{row.kind === "bed" ? "Bed" : "Patio"}</td>
                    <td>{(Math.round(row.hours * 2) / 2).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </>
    );
  }

  return (
    <div className="sun-overlay" role="dialog" aria-modal="true" aria-label="Sun and shadow">
      <div className="sun-panel">
        <header className="design-header">
          <h2>Sun and shadow</h2>
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </header>
        {body}
      </div>
    </div>
  );
}
