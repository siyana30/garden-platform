import { useState } from "react";
import type { Brief } from "./api";
import { displayName } from "./constants";
import { PlanTopBar } from "./PlanTopBar";
import { SunPanel } from "./SunPanel";
import "./design.css";

interface Props {
  brief: Brief;
  onOpenSetup: () => void;
  onOpenPlan: () => void;
}

// Step 3. The planting design itself is still to come; the sun and shadow view opens from the top bar.
export function DesignPage({ brief, onOpenSetup, onOpenPlan }: Props) {
  const [sunOpen, setSunOpen] = useState(false);

  return (
    <>
      <PlanTopBar
        title={displayName(brief)}
        current={3}
        onOpenSetup={onOpenSetup}
        onOpenPlan={onOpenPlan}
        onShowSun={() => setSunOpen(true)}
      />
      <main className="design-page" />
      {sunOpen && <SunPanel brief={brief} onClose={() => setSunOpen(false)} />}
    </>
  );
}
