import { createFileRoute } from "@tanstack/react-router";
import { ProjectsPage } from "@/components/grove/projects";
import { Shell } from "@/components/grove/shell";

export const Route = createFileRoute("/projects")({ component: ProjectsRoutePage });

function ProjectsRoutePage() {
  return (
    <Shell>
      <ProjectsPage />
    </Shell>
  );
}
