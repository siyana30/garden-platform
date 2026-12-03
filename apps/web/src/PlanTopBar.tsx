import type { ReactNode } from "react";
import { CheckIcon, UndoIcon } from "./PlanIcons";
import "./plan.css";

export type SaveState = "saved" | "unsaved" | "saving" | "failed";

// The four steps of the platform. Setup is finished, Plan is where we are, Design and Present come later.
const STEPS = [
  { number: 1, name: "Setup" },
  { number: 2, name: "Plan" },
  { number: 3, name: "Design" },
  { number: 4, name: "Present" },
] as const;
const CURRENT_STEP = 2;

const STATUS_TEXT: Record<SaveState, string> = {
  saved: "Saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  failed: "Not saved",
};

interface Props {
  title: string;
  saveState: SaveState;
  canSave: boolean;
  canUndo: boolean;
  onSave: () => void;
  onUndo: () => void;
  onOpenSetup: () => void;
  onComplete: () => void;
  // The zoom and north controls, on the right.
  children: ReactNode;
}

export function PlanTopBar({
  title,
  saveState,
  canSave,
  canUndo,
  onSave,
  onUndo,
  onOpenSetup,
  onComplete,
  children,
}: Props) {
  return (
    <header className="plan-topbar">
      <div className="plan-topbar-start">
        <strong className="plan-topbar-title" title={title}>
          {title}
        </strong>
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
        <button type="button" onClick={onComplete} disabled={saveState === "saving"}>
          Complete, go to design
        </button>
      </div>

      <nav className="plan-steps" aria-label="Steps">
        <ol>
          {STEPS.map((step) => {
            const state = step.number === CURRENT_STEP ? "current" : step.number < CURRENT_STEP ? "done" : "upcoming";
            const label = (
              <>
                <span className="plan-step-number">{state === "done" ? "✓" : step.number}</span>
                <span className="plan-step-name">{step.name}</span>
              </>
            );
            return (
              <li key={step.number} aria-current={state === "current" ? "step" : undefined}>
                {step.number === 1 ? (
                  <button
                    type="button"
                    className={`plan-step ${state}`}
                    onClick={onOpenSetup}
                    title="Back to the project overview"
                  >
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
