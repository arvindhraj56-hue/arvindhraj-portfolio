import { Fragment, useCallback, useEffect, useState, type FormEvent } from "react";
import { api, loadProjects, STATIC, type Project } from "./api";
import FalseAlarms from "./FalseAlarms";
import FigureView, { Shots } from "./Figures";

const EMAIL = "arvindhraj56@gmail.com";
const PHONE = "9159594312";

const SKILLS = [
  { name: "Machine learning", items: "Random forest, SVM, decision trees, gradient boosting, XGBoost" },
  { name: "Deep learning", items: "CNNs, LSTMs, working with large language models" },
  { name: "Statistics", items: "Regression, Bayesian networks, hypothesis tests, PCA, feature selection" },
  { name: "Building", items: "Python, TypeScript, React, Model Context Protocol, LoRaWAN" }
];

function Entry({ p }: { p: Project }) {
  return (
    <article className={p.figure ? "entry" : "entry no-figure"}>
      <div>
        <h3>{p.title}</h3>
        {p.context && <p className="context">{p.context}</p>}
        <p className="summary">{p.summary}</p>
        {p.points.length > 0 && <ul className="points">{p.points.map(x => <li key={x}>{x}</li>)}</ul>}
        {p.stack.length > 0 && <p className="stack"><b>Built with</b> {p.stack.map((x, i) => <Fragment key={x}>{i > 0 && ", "}<span>{x}</span></Fragment>)}</p>}
      </div>
      {p.figure && <FigureView figure={p.figure} />}
      {p.figure?.images && <Shots images={p.figure.images} />}
    </article>
  );
}

function Contact() {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (STATIC) {
      const f = new FormData(form);
      const body = `${f.get("text")}\n\n${f.get("name")}`;
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent("Message from your portfolio")}&body=${encodeURIComponent(body)}`;
      return;
    }
    setState("sending");
    setError("");
    try {
      await api("contact", "POST", Object.fromEntries(new FormData(form)));
      form.reset();
      setState("sent");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  return (
    <section className="contact" id="contact">
      <div className="wrap contact-grid">
        <div>
          <h2>Contact me</h2>
          <p>{STATIC
            ? "Email or call me, or write a message here and send it from your email app."
            : "Email or call me, or leave a message here and I'll write back."}</p>
          <p className="direct">
            <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
            <a href={`tel:+91${PHONE}`}>+91 {PHONE.slice(0, 5)} {PHONE.slice(5)}</a>
          </p>
        </div>
        <form onSubmit={send} onInput={() => state === "sent" && setState("idle")}>
          <label className={STATIC ? "wide" : undefined}>Your name<input name="name" autoComplete="name" required maxLength={120} /></label>
          {!STATIC && <label>Your email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>}
          <label className="wide">Message<textarea name="text" rows={5} required maxLength={4000} /></label>
          <label className="trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <div className="wide send">
            <button className="primary" disabled={state === "sending"}>{STATIC ? "Open in email app" : state === "sending" ? "Sending" : "Send message"}</button>
            <p role="status" className={error ? "error" : undefined}>{error || (state === "sent" && "Message sent. Thank you.")}</p>
          </div>
        </form>
      </div>
    </section>
  );
}

export default function Home() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    loadProjects().then(setProjects, (e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  // The page grows once the projects arrive, so a link such as /#contact is followed then.
  useEffect(() => {
    if (projects && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }, [projects]);

  const list = (kind: Project["kind"]) => {
    if (error) return <p className="notice">{error} <button className="quiet" onClick={load}>Try again</button></p>;
    if (!projects) return <p className="notice">Loading</p>;
    return projects.filter(p => p.kind === kind).map(p => <Entry key={p.id} p={p} />);
  };

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="wrap top">
        <a href="#main" className="mark">Arvindhraj</a>
        <nav aria-label="Main">
          <a href="#research">Research</a>
          <a href="#projects">Projects</a>
          <a href="#contact">Contact</a>
        </nav>
      </header>
      <main id="main">
        <section className="wrap hero">
          <div className="intro">
            <h1>Arvindhraj R&nbsp;K</h1>
            <p>
              I'm a data science student at Amrita Vishwa Vidyapeetham, Coimbatore. I build models that spot network
              attacks, coach people and explain business numbers.
            </p>
            <div className="actions">
              <a className="primary" href="#projects">See my projects</a>
              <a className="secondary" href={`mailto:${EMAIL}`}>Email me</a>
            </div>
          </div>
          <FalseAlarms />
        </section>
        <section className="wrap block" id="research">
          <h2>Research papers</h2>
          {list("research")}
        </section>
        <section className="wrap block" id="projects">
          <h2>Projects</h2>
          {list("project")}
        </section>
        <section className="wrap block">
          <h2>What I work with</h2>
          <dl className="skills">{SKILLS.map(s => <div key={s.name}><dt>{s.name}</dt><dd>{s.items}</dd></div>)}</dl>
        </section>
        <Contact />
      </main>
      <footer className="wrap">Arvindhraj R K, Coimbatore, India</footer>
    </>
  );
}
