import "./forms.css";
import { BriefsPage } from "./BriefsPage";

// Single-user mode: the app opens straight onto client briefs (step 1).
// Sign-in (LoginForm.tsx, the /api/auth routes) is built but not in the flow.
export function App() {
  return (
    <main className="app">
      <header className="app-header">
        <div>
          <h1>Garden Platform</h1>
          <p>Client briefs and site map</p>
        </div>
      </header>
      <BriefsPage />
    </main>
  );
}
