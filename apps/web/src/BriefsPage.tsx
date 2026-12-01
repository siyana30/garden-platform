import { useEffect, useState } from "react";
import { listBriefs, type Brief } from "./api";
import { BriefForm } from "./BriefForm";
import { formatEuro, MAINTENANCE_LABELS } from "./constants";

type View = { kind: "list" } | { kind: "form"; brief: Brief | null };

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

  if (view.kind === "form") {
    return (
      <BriefForm
        brief={view.brief}
        onCancel={() => setView({ kind: "list" })}
        onSaved={() => {
          setView({ kind: "list" });
          void load();
        }}
      />
    );
  }

  return (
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
          <li key={brief.id}>
            <button type="button" className="card brief-item" onClick={() => setView({ kind: "form", brief })}>
              <strong>{brief.clientName}</strong>
              <span>
                {brief.householdSize} in household · maintenance {MAINTENANCE_LABELS[brief.maintenanceTolerance]}
                {brief.budgetMin !== null && brief.budgetMax !== null
                  ? ` · budget ${formatEuro(brief.budgetMin)} to ${formatEuro(brief.budgetMax)}`
                  : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
