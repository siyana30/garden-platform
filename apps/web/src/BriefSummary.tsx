import type { Brief } from "./api";
import { displayName, formatEuro, MAINTENANCE_LABELS } from "./constants";

interface Props {
  brief: Brief;
  location?: string;
}

// The brief at a glance, shown at the top of the site map so the designer keeps the client in view.
export function BriefSummary({ brief, location }: Props) {
  const zones = brief.zonesWanted;
  const tags = brief.lifestyleTags;
  const budget =
    brief.budgetMin !== null && brief.budgetMax !== null
      ? `${formatEuro(brief.budgetMin)} to ${formatEuro(brief.budgetMax)}`
      : "Not set";

  return (
    <section className="card brief-summary" aria-label="Brief summary">
      <div className="brief-summary-head">
        <strong>{displayName(brief)}</strong>
        {location && <span className="summary-location">Location: {location}</span>}
        <span className="muted">
          {brief.householdSize} in household · maintenance {MAINTENANCE_LABELS[brief.maintenanceTolerance]} · budget{" "}
          {budget}
        </span>
      </div>

      {brief.lifestyle && <p className="summary-note">{brief.lifestyle}</p>}

      {tags.length > 0 && (
        <div className="summary-row">
          <span className="summary-label">Lifestyle</span>
          <div className="summary-chips">
            {tags.map((tag) => (
              <span key={tag} className="summary-chip">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="summary-row">
        <span className="summary-label">Zones wanted ({zones.length})</span>
        {zones.length === 0 ? (
          <span className="muted">None selected</span>
        ) : (
          <div className="summary-chips">
            {zones.map((zone) => (
              <span key={zone} className="summary-chip">
                {zone}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
