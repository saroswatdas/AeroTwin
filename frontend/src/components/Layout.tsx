import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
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
        <small>THERMAL RESEARCH WORKSTATION</small>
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
  return (
    <div className={`app-shell ${theme === "light" ? "light" : ""}`}>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <button className="brand-button" onClick={home}>
          <Logo />
        </button>
        <button
          className="mobile-close icon-btn"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        >
          <X size={18} />
        </button>
        <div className="workspace-label">
          <span className="workspace-avatar">AT</span>
          <div>
            <b>Research workspace</b>
            <small>Single-user · Local CPU</small>
          </div>
        </div>
        <nav>
          {groups.map((group) => (
            <div className="nav-group" key={group.name}>
              <p>{group.name}</p>
              {group.items.map(([id, label, Icon]) => (
                <button
                  key={id}
                  className={`nav-item ${id === page ? "active" : ""}`}
                  aria-current={page === id ? "page" : undefined}
                  onClick={() => {
                    go(id);
                    setOpen(false);
                  }}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                  {id === page && <i />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <span className="avatar">A</span>
          <div>
            <b>AeroTwin</b>
            <small>Local workstation</small>
          </div>
          <button
            className="icon-btn"
            aria-label="Documentation"
            onClick={() => go("docs")}
          >
            <CircleHelp size={18} />
          </button>
        </div>
      </aside>
      {open && (
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="main-shell">
        <header className="topbar">
          <button
            className="mobile-menu icon-btn"
            aria-label="Open navigation"
            onClick={() => setOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            Workspace <span>/</span> <b>{pageNames[page]}</b>
          </div>
          <div className="top-actions">
            <button className="btn ghost compact" onClick={home}>
              Home <ArrowUpRight size={14} />
            </button>
          </div>
        </header>
        <main className="content">{children}</main>
        <footer className="statusbar">
          <span>Local research workflow</span>
          <span>SI blade model · Dimensionless benchmark</span>
        </footer>
      </div>
    </div>
  );
}
