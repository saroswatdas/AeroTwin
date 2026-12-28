// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import App from "./App";

vi.mock("./components/BladeViewer", () => ({
  default: () => <div>Neutral blade preview</div>,
}));

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) || null,
    setItem: (key: string, value: string) => values.set(key, value),
    clear: () => values.clear(),
  });
  vi.stubGlobal("scrollTo", vi.fn());
  location.hash = "#landing";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("reopens the guided benchmark without duplicating the project or dataset", async () => {
  const calls: string[] = [];
  let exists = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, options?: RequestInit) => {
      const path = String(input);
      calls.push(`${options?.method || "GET"} ${path}`);
      let body: unknown;
      if (path.endsWith("/projects") && options?.method === "POST") {
        exists = true;
        body = {
          id: "project-1",
          name: "Guided heat benchmark",
          archived: false,
          created_at: new Date().toISOString(),
        };
      } else if (path.endsWith("/projects"))
        body = {
          items: exists
            ? [
                {
                  id: "project-1",
                  name: "Guided heat benchmark",
                  archived: false,
                  created_at: new Date().toISOString(),
                },
              ]
            : [],
          total: exists ? 1 : 0,
        };
      else if (path.includes("/datasets/benchmark")) body = { id: "data-1" };
      else if (path.endsWith("/runs")) body = { items: [], total: 0 };
      else body = [];
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Run guided example" }));
  await screen.findByRole("heading", { name: "Training" });
  location.hash = "#landing";
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  await screen.findByRole("button", { name: "Run guided example" });
  fireEvent.click(screen.getByRole("button", { name: "Run guided example" }));
  await screen.findByRole("heading", { name: "Training" });
  await waitFor(() =>
    expect(calls.filter((c) => c === "POST /api/v1/projects")).toHaveLength(1),
  );
  expect(calls.filter((c) => c.includes("/datasets/benchmark"))).toHaveLength(
    2,
  );
});
