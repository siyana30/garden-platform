import { useRef, useState } from "react";
import type { Brief, ProjectSummary } from "./api";
import { BriefForm } from "./BriefForm";
import { DesignPage } from "./DesignPage";
import { OverviewPage } from "./OverviewPage";
import { PlanPage } from "./PlanPage";
import { ProjectsPage } from "./ProjectsPage";
import { SitePage } from "./SitePage";
import { StepIndicator } from "./StepIndicator";
import { StylePage } from "./StylePage";
import "./projects.css";

type View =
  | { kind: "home" }
  | { kind: "brief"; brief: Brief | null }
  | { kind: "site"; brief: Brief }
  | { kind: "style"; brief: Brief }
  | { kind: "overview"; brief: Brief }
  | { kind: "plan"; brief: Brief }
  | { kind: "design"; brief: Brief };

// Walks a project through its four steps. The home page lists every project.
export function ProjectFlow() {
  const [view, setView] = useState<View>({ kind: "home" });
  // The brief form saves as it goes. Navigation waits for any save still running.
  const flushRef = useRef<() => Promise<Brief | null>>(async () => null);

  async function goHome() {
    await flushRef.current();
    setView({ kind: "home" });
  }

  // A draft resumes at the first step it has not finished. A completed project opens on the overview.
  function open(project: ProjectSummary) {
    if (project.status === "complete" || (project.hasLocation && project.styleCount > 0)) {
      setView({ kind: "overview", brief: project });
    } else if (!project.hasLocation) {
      setView({ kind: "site", brief: project });
    } else {
      setView({ kind: "style", brief: project });
    }
  }

  if (view.kind === "home") {
    return <ProjectsPage onNew={() => setView({ kind: "brief", brief: null })} onOpen={open} />;
  }

  const step = view.kind === "overview" ? 4 : view.kind === "style" ? 3 : view.kind === "site" ? 2 : 1;
  // The plan and design come after the four steps, so the step bar is not shown for them.
  const showSteps = view.kind !== "plan" && view.kind !== "design";

  return (
    <>
      <div className="flow-nav">
        <button type="button" className="secondary" onClick={() => void goHome()}>
          All projects
        </button>
      </div>
      {showSteps && <StepIndicator current={step} />}

      {view.kind === "brief" && (
        <BriefForm
          brief={view.brief}
          flushRef={flushRef}
          onNext={(saved) => setView({ kind: "site", brief: saved })}
        />
      )}
      {view.kind === "site" && (
        <SitePage
          brief={view.brief}
          onBack={() => setView({ kind: "brief", brief: view.brief })}
          onNext={() => setView({ kind: "style", brief: view.brief })}
        />
      )}
      {view.kind === "style" && (
        <StylePage
          brief={view.brief}
          onBack={() => setView({ kind: "site", brief: view.brief })}
          onNext={() => setView({ kind: "overview", brief: view.brief })}
        />
      )}
      {view.kind === "overview" && (
        <OverviewPage
          brief={view.brief}
          onBack={() => setView({ kind: "style", brief: view.brief })}
          onOpenPlan={() => setView({ kind: "plan", brief: view.brief })}
          onCompleted={() => setView({ kind: "plan", brief: view.brief })}
        />
      )}
      {view.kind === "plan" && (
        <PlanPage
          brief={view.brief}
          onBack={() => setView({ kind: "overview", brief: view.brief })}
          onComplete={() => setView({ kind: "design", brief: view.brief })}
        />
      )}
      {view.kind === "design" && (
        <DesignPage
          brief={view.brief}
          onOpenSetup={() => setView({ kind: "overview", brief: view.brief })}
          onOpenPlan={() => setView({ kind: "plan", brief: view.brief })}
        />
      )}
    </>
  );
}
