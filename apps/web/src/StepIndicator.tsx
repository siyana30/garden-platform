import { PLATFORM_STEPS } from "./constants";
import "./steps.css";

interface Props {
  current: number;
}

// Shows the platform's steps across the top. Finished steps are ticked, the current one is highlighted.
export function StepIndicator({ current }: Props) {
  return (
    <nav aria-label="Platform steps">
      <ol className="platform-steps">
        {PLATFORM_STEPS.map((step) => {
          const state = step.number === current ? "current" : step.number < current ? "done" : "upcoming";
          return (
            <li key={step.number} className={`platform-step ${state}`} aria-current={state === "current" ? "step" : undefined}>
              <span className="platform-step-number">{state === "done" ? "✓" : step.number}</span>
              <span className="platform-step-name">{step.name}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
