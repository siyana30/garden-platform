import type { ReactNode } from "react";
import { CheckIcon, UndoIcon } from "./PlanIcons";
import "./plan.css";

export type SaveState = "saved" | "unsaved" | "saving" | "failed";

// The four steps of the platform. Setup is finished, Plan and Design are the ones with a page of their own, Present comes later.
const STEPS = [
  { number: 1, name: "Setup" },
  { number: 2, name: "Plan" },
  { number: 3, name: "Design" },
  { number: 4, name: "Present" },
] as const;

const STATUS_TEXT: Record<SaveState, string> = {
  saved: "Saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  failed: "Not saved",
};

interface Props {
  title: string;
  // Which step the page is on: 2 for the plan, 3 for the design.
  current: 2 | 3;
  // Save and undo are shown only on the plan, where things are edited.
  saveState?: SaveState;
  canSave?: boolean;
  canUndo?: boolean;
  onSave?: () => void;
  onUndo?: () => void;
  onOpenSetup: () => void;
  onOpenPlan?: () => void;
  // Only the plan has this: it saves and moves on to the design step.
  onComplete?: () => void;
  onShowSun: () => void;
  // Zoom and north controls on the right, for the plan.
  children?: ReactNode;
}

export function PlanTopBar({
  title,
  current,
  saveState,
  canSave,
  canUndo,
  onSave,
  onUndo,
  onOpenSetup,
  onOpenPlan,
  onComplete,
  onShowSun,
  children,
}: Props) {
  return (
    <header className="plan-topbar">
      <div className="plan-topbar-start">
        <strong className="plan-topbar-title" title={title}>
          {title}
        </strong>
        {onSave && saveState && (
          <>
            <button type="button" onClick={onSave} disabled={!canSave}>
              {saveState === "saving" ? "Saving…" : "Save plan"}
            </button>
            <span className={`plan-status ${saveState}`} role="status">
              {saveState === "saved" && <CheckIcon />}
              {STATUS_TEXT[saveState]}
            </span>
            <button type="button" className="plan-icon" onClick={onUndo} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
              <UndoIcon />
            </button>
          </>
        )}
        {onComplete && (
          <button type="button" onClick={onComplete} disabled={saveState === "saving"}>
            Complete, go to design
          </button>
        )}
        <button type="button" className="secondary" onClick={onShowSun}>
          Sun and shadow
        </button>
      </div>

      <nav className="plan-steps" aria-label="Steps">
        <ol>
          {STEPS.map((step) => {
            const state = step.number === current ? "current" : step.number < current ? "done" : "upcoming";
            const label = (
              <>
                <span className="plan-step-number">{state === "done" ? "✓" : step.number}</span>
                <span className="plan-step-name">{step.name}</span>
              </>
            );
            // Setup always goes back to the overview. Plan can be reopened from the design step.
            const onClick = step.number === 1 ? onOpenSetup : step.number === 2 ? onOpenPlan : undefined;
            return (
              <li key={step.number} aria-current={state === "current" ? "step" : undefined}>
                {onClick && state !== "current" ? (
                  <button type="button" className={`plan-step ${state}`} onClick={onClick} title={`Back to ${step.name.toLowerCase()}`}>
                    {label}
                  </button>
                ) : (
                  <span className={`plan-step ${state}`}>{label}</span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="plan-topbar-end">{children}</div>
    </header>
  );
}
