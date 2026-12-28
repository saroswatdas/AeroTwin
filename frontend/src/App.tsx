import { useEffect, useState } from "react";
import Layout, { pageNames } from "./components/Layout";
import Landing from "./pages/Landing";
import Workspace from "./pages/Workspace";
import {
  api,
  defaults,
  json,
  type Config,
  type Page,
  type Project,
  type Run,
} from "./api";
function route(): Page | "landing" {
  const hash = location.hash.slice(1) || "simulation";
  return Object.prototype.hasOwnProperty.call(pageNames, hash)
    ? (hash as Page)
    : "landing";
}
export default function App() {
  const [page, setPage] = useState(route),
    [projects, setProjects] = useState<Project[]>([]),
    [projectId, setProjectId] = useState(
      localStorage.getItem("at-selected-project") || "",
    ),
    [runs, setRuns] = useState<Run[]>([]),
    [config, setConfig] = useState<Config>(defaults),
    [theme, setTheme] = useState(localStorage.getItem("at-theme") || "dark"),
    [online, setOnline] = useState(false),
    [error, setError] = useState("");
  const go = (p: Page | "landing") => {
    location.hash = p === "landing" ? "landing" : p;
    setPage(p);
    window.scrollTo(0, 0);
  };
  async function refresh() {
    if (location.protocol === "file:") return;
    try {
      const p = await api<{ items: Project[] }>("/projects");
      setProjects(p.items);
      setOnline(true);
      setError("");
      const chosen = p.items.find((x) => x.id === projectId) || p.items[0];
      if (chosen && chosen.id !== projectId) setProjectId(chosen.id);
      if (chosen) {
        const r = await api<{ items: Run[] }>(`/projects/${chosen.id}/runs`);
        setRuns(r.items);
      }
    } catch (e) {
      setOnline(false);
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    const onHash = () => setPage(route());
    window.addEventListener("hashchange", onHash);
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => {
      window.removeEventListener("hashchange", onHash);
      clearInterval(timer);
    };
  }, [projectId]);
  useEffect(() => {
    localStorage.setItem("at-selected-project", projectId);
  }, [projectId]);
  useEffect(() => {
    localStorage.setItem("at-theme", theme);
  }, [theme]);
  async function guided() {
    try {
      let p = projects.find((x) => x.name === "Guided heat benchmark");
      if (!p)
        p = await api<Project>(
          "/projects",
          json({ name: "Guided heat benchmark" }),
        );
      setProjectId(p.id);
      await api(`/projects/${p.id}/datasets/benchmark`, json({}));
      go("training");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
      go("overview");
    }
  }
  return page === "landing" ? (
    <Landing enter={() => go("overview")} guided={guided} error={error} />
  ) : (
    <Layout page={page} go={go} home={() => go("landing")} theme={theme}>
      <Workspace
        {...{
          page,
          go,
          projects,
          projectId,
          setProjectId,
          runs,
          config,
          setConfig,
          theme,
          setTheme,
          online,
          error,
          refresh,
        }}
      />
    </Layout>
  );
}
