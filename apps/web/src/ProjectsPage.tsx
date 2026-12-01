import { useEffect, useState } from "react";
import { listBriefs, type ProjectSummary } from "./api";
import { UNTITLED_PROJECT } from "./constants";
import "./projects.css";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

interface Props {
  onNew: () => void;
  onOpen: (project: ProjectSummary) => void;
}

// The home page: every project as a card, with a card to start a new one.
export function ProjectsPage({ onNew, onOpen }: Props) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listBriefs()
      .then(setProjects)
      .catch(() => setError("Could not load the projects."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="projects-page">
      <h2>Garden planning</h2>

      {error && <p className="error" role="alert">{error}</p>}

      <div className="projects-grid">
        <button type="button" className="project-card project-new" onClick={onNew}>
          <span className="project-plus" aria-hidden="true">+</span>
          <span>New project</span>
        </button>

        {projects.map((project) => (
          <button type="button" key={project.id} className="project-card" onClick={() => onOpen(project)}>
            <span className="project-top">
              {project.status === "draft" && <span className="project-status">Draft</span>}
            </span>
            <strong className="project-name">{project.clientName.trim() || UNTITLED_PROJECT}</strong>
            <span className="project-meta">{project.hasLocation ? [project.placeName, project.country].filter(Boolean).join(", ") : "No location yet"}</span>
            <span className="project-meta">{formatDate(project.createdAt)}</span>
          </button>
        ))}
      </div>

      {!loading && projects.length === 0 && <p className="muted">No projects yet. Start with a new one.</p>}
    </section>
  );
}
