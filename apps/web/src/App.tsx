import "./forms.css";
import { BriefsPage } from "./BriefsPage";
import { StepIndicator } from "./StepIndicator";

// Single-user mode: the app opens straight onto client briefs (step 1).
// Sign-in (LoginForm.tsx, the /api/auth routes) is built but not in the flow.
export function App() {
  return (
    <main className="app">
      <header className="app-header">
        <div>
          <h1>Garden Platform</h1>
          <p>Step 1 of 4: Client brief</p>
        </div>
      </header>
      <StepIndicator current={1} />
      <BriefsPage />
    </main>
  );
}
