import "./forms.css";
import { useEffect, useState } from "react";
import { me } from "./api";
import { BriefsPage } from "./BriefsPage";
import { LoginForm } from "./LoginForm";

type Designer = { email: string } | null;

// Opens straight onto client briefs when the server is in single-user mode
// (SKIP_AUTH=true, which answers as the owner). Otherwise it asks for sign-in first.
export function App() {
  // undefined while checking the session, null when signed out.
  const [designer, setDesigner] = useState<Designer | undefined>(undefined);

  useEffect(() => {
    me().then(setDesigner).catch(() => setDesigner(null));
  }, []);

  if (designer === undefined) {
    return <main className="app"><p className="muted">Loading…</p></main>;
  }
  if (designer === null) {
    return <LoginForm onSignedIn={(signedIn) => setDesigner(signedIn)} />;
  }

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
