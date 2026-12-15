import { ArrowRight, Atom, BarChart3, ShieldCheck } from "lucide-react";
import { Logo } from "../components/Layout";
import BladeViewer from "../components/BladeViewer";
export default function Landing({
  enter,
  guided,
  error,
}: {
  enter: () => void;
  guided: () => void;
  error: string;
}) {
  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo />
        <nav>
          <a href="#method">Method</a>
          <a href="#documentation">Documentation</a>
        </nav>
        <button className="btn primary" onClick={enter}>
          Open workspace <ArrowRight size={16} />
        </button>
      </header>
      <main className="landing-main">
        <section className="hero">
          <div>
            <div className="eyebrow">PHYSICS-INFORMED THERMAL DIGITAL TWIN</div>
            <h1>Explore how heat moves through a turbine blade.</h1>
            <p>
              Configure a 1D transient thermal study, train a real
              physics-informed model, and compare predictions with documented
              references on your own CPU.
            </p>
            <div className="actions">
              <button className="btn primary" onClick={enter}>
                Open workspace <ArrowRight size={17} />
              </button>
              <button className="btn ghost" onClick={guided}>
                Run guided example
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            <small>
              Local research workstation · No live sensor or CFD claims
            </small>
          </div>
          <BladeViewer title="Procedural blade preview" />
        </section>
        <section className="landing-section" id="method">
          <div className="eyebrow">METHOD</div>
          <h2>Configure → Compute → Validate</h2>
          <div className="grid three">
            {[
              {
                Icon: Atom,
                t: "Configure",
                d: "Set material assumptions, boundary temperatures and training settings.",
              },
              {
                Icon: BarChart3,
                t: "Compute",
                d: "Run an implicit spanwise solver or a PyTorch PINN on CPU.",
              },
              {
                Icon: ShieldCheck,
                t: "Validate",
                d: "Inspect real reference fields, errors, losses and reproducible exports.",
              },
            ].map(({ Icon, t, d }) => (
              <article className="panel feature" key={t}>
                <Icon size={25} />
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </section>
        <section
          className="landing-section panel info-section"
          id="documentation"
        >
          <div>
            <h2>Know the model’s limits.</h2>
            <p>
              The blade study is a reduced-order 1D spanwise model projected
              onto a procedural 3D display mesh. It is not a 3D PDE solution or
              experimental validation. The benchmark uses a dimensionless
              analytic heat-equation reference.
            </p>
            <button className="btn ghost" onClick={enter}>
              Read documentation
            </button>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <Logo />
        <span>AeroTwin · Local engineering research</span>
      </footer>
    </div>
  );
}
