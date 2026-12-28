import { useState, type ReactNode } from "react";
import {
  Download,
  BookOpen,
  Box,
  BrainCircuit,
  BarChart3,
  CircleHelp,
  Cpu,
  Database,
  FileText,
  FolderOpen,
  GitCompare,
  History,
  Layers,
  LayoutDashboard,
  Menu,
  Orbit,
  Settings,
  Sigma,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Page } from "../api";
const groups: { name: string; items: [Page, string, LucideIcon][] }[] = [
  {
    name: "WORKSPACE",
    items: [
      ["overview", "Overview", LayoutDashboard],
      ["projects", "Projects", FolderOpen],
      ["datasets", "Datasets", Database],
    ],
  },
  {
    name: "SETUP",
    items: [
      ["geometry", "Geometry", Box],
      ["materials", "Materials", Layers],
      ["physics", "Physics", Sigma],
      ["setup", "Boundary conditions", SlidersHorizontal],
    ],
  },
  {
    name: "COMPUTE",
    items: [
      ["pinn", "PINN configuration", BrainCircuit],
      ["training", "Training", Cpu],
      ["simulation", "Simulation", Orbit],
      ["history", "Run history", History],
    ],
  },
  {
    name: "ANALYSIS",
    items: [
      ["results", "Results", BarChart3],
      ["validation", "Validation", GitCompare],
      ["scenarios", "Scenarios", Layers],
      ["twin", "Playback", Cpu],
    ],
  },
  {
    name: "RESOURCES",
    items: [
      ["reports", "Reports", FileText],
      ["docs", "Documentation", BookOpen],
      ["settings", "Settings", Settings],
    ],
  },
];
export const pageNames = Object.fromEntries(
  groups.flatMap((g) => g.items.map(([id, name]) => [id, name])),
) as Record<Page, string>;
export function Logo() {
  return (
    <div className="brand">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M5 32 20 4 35 32 23 27 20 17 17 27Z" fill="#42d4ec" />
        <path d="M20 17 23 27 20 25 17 27Z" fill="#1688a3" />
      </svg>
      <div>
        <strong>AeroTwin</strong>
        <small>THERMAL LAB</small>
      </div>
    </div>
  );
}
export default function Layout({
  page,
  go,
  home,
  children,
  theme,
}: {
  page: Page;
  go: (p: Page) => void;
  home: () => void;
  children: ReactNode;
  theme: string;
}) {
  const [open, setOpen] = useState(false);
  function visit(p: Page) {
    setOpen(false);
    go(p);
  }
  return (
    <div
      className="lab rail-layout"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        className="menu-toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Workspace menu"
      >
        <Menu size={20} />
      </button>
      {open && (
        <button
          aria-label="Dismiss navigation"
          className="veil"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={"rail" + (open ? " visible" : "")}>
        <button
          aria-label="Close menu"
          className="menu-close"
          onClick={() => setOpen(false)}
        >
          <X size={18} />
        </button>
        <button className="brand-button" onClick={() => visit("simulation")}>
          <Logo />
        </button>
        <div className="rail-label">Workspace</div>
        <nav aria-label="Workspace">
          {(
            [
              ["simulation", "Simulation", Orbit],
              ["datasets", "Dataset", Database],
              ["training", "Training", BrainCircuit],
              ["validation", "Analysis", BarChart3],
              ["reports", "Export", Download],
            ] as [Page, string, LucideIcon][]
          ).map(([id, label, I]) => (
            <button
              key={id}
              aria-current={page === id ? "page" : undefined}
              onClick={() => visit(id)}
            >
              <I size={17} />
              {label}
            </button>
          ))}
        </nav>
        <button
          className="projects-btn"
          title="Manage projects"
          aria-label="Manage projects"
          onClick={() => visit("projects")}
        >
          <FolderOpen size={18} />
          Projects
        </button>
      </aside>
      {children}
    </div>
  );
}
