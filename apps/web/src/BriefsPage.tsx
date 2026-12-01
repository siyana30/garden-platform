import { useEffect, useState } from "react";
import { listBriefs, type Brief } from "./api";
import { BriefForm } from "./BriefForm";
import { formatEuro, MAINTENANCE_LABELS } from "./constants";
import { OverviewPage } from "./OverviewPage";
import { SitePage } from "./SitePage";
import { StylePage } from "./StylePage";
import { StepIndicator } from "./StepIndicator";

type View =
  | { kind: "list" }
  | { kind: "form"; brief: Brief | null }
  | { kind: "site"; brief: Brief }
  | { kind: "style"; brief: Brief }
  | { kind: "overview"; brief: Brief };

// Going back to the list reloads it, so any changes made on the site map show there.

export function BriefsPage() {
  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [view, setView] = useState<View>({ kind: "list" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setBriefs(await listBriefs());
    } catch {
      setError("Could not load briefs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  // The step bar follows the page: briefs 1, site map 2, style 3, overview 4.
  const step = view.kind === "overview" ? 4 : view.kind === "style" ? 3 : view.kind === "site" ? 2 : 1;
  const stepBar = <StepIndicator current={step} />;

  if (view.kind === "site") {
    return (
      <>
        {stepBar}
        <SitePage
          brief={view.brief}
          onBack={() => {
            setView({ kind: "list" });
            void load();
          }}
          onNext={() => setView({ kind: "style", brief: view.brief })}
        />
      </>
    );
  }

  if (view.kind === "style") {
    return (
      <>
        {stepBar}
        <StylePage
          brief={view.brief}
          onBack={() => setView({ kind: "site", brief: view.brief })}
          onNext={() => setView({ kind: "overview", brief: view.brief })}
        />
      </>
    );
  }

  if (view.kind === "overview") {
    return (
      <>
        {stepBar}
        <OverviewPage brief={view.brief} onBack={() => setView({ kind: "style", brief: view.brief })} />
      </>
    );
  }

  if (view.kind === "form") {
    return (
      <>
        {stepBar}
        <BriefForm
          brief={view.brief}
          onCancel={() => setView({ kind: "list" })}
          onSaved={() => {
            setView({ kind: "list" });
            void load();
          }}
          onNext={(saved) => setView({ kind: "site", brief: saved })}
        />
      </>
    );
  }

  return (
    <>
      {stepBar}
      <section>
        <div className="toolbar">
          <h2>Client briefs</h2>
          <button type="button" onClick={() => setView({ kind: "form", brief: null })}>
            New brief
          </button>
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        {loading && <p>Loading…</p>}
        {!loading && briefs.length === 0 && <p>No briefs yet. Start with a new brief for a client.</p>}

        <ul className="brief-list">
          {briefs.map((brief) => (
            <li key={brief.id} className="brief-row">
              <button type="button" className="card brief-item" onClick={() => setView({ kind: "form", brief })}>
                <strong>{brief.clientName}</strong>
                <span>
                  {brief.householdSize} in household · maintenance {MAINTENANCE_LABELS[brief.maintenanceTolerance]}
                  {brief.budgetMin !== null && brief.budgetMax !== null
                    ? ` · budget ${formatEuro(brief.budgetMin)} to ${formatEuro(brief.budgetMax)}`
                    : ""}
                </span>
              </button>
              <button type="button" className="secondary" onClick={() => setView({ kind: "site", brief })}>
                Site map
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
