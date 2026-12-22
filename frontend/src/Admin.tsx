import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, ApiError, type Message, type Project, type ProjectText } from "./api";

const EMPTY: ProjectText = { kind: "project", title: "", context: "", summary: "", points: [], stack: [], hidden: false };
const parts = (text: FormDataEntryValue | null, by: RegExp) => String(text ?? "").split(by).map(x => x.trim()).filter(Boolean);

function Login({ done }: { done: () => void }) {
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await api("login", "POST", { password: new FormData(e.currentTarget).get("password") });
      done();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <main className="wrap login">
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <label>Password<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
        <button className="primary">Sign in</button>
        <p role="alert" className="error">{error}</p>
      </form>
      <p>No password yet? Run <code>start.ps1 -Password</code> to set one.</p>
    </main>
  );
}

function Editor({ start, save, close }: { start: ProjectText; save: (p: ProjectText) => Promise<void>; close: () => void }) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void save({
      kind: f.get("kind") as ProjectText["kind"],
      title: String(f.get("title")),
      context: String(f.get("context")),
      summary: String(f.get("summary")),
      points: parts(f.get("points"), /\n/),
      stack: parts(f.get("stack"), /,/),
      hidden: f.get("hidden") === "on"
    });
  }
  return (
    <form className="editor" onSubmit={submit}>
      <label>Title<input name="title" defaultValue={start.title} required maxLength={200} /></label>
      <label>Section
        <select name="kind" defaultValue={start.kind}><option value="research">Research papers</option><option value="project">Projects</option></select>
      </label>
      <label className="wide">Line under the title<input name="context" defaultValue={start.context} maxLength={300} /></label>
      <label className="wide">Summary<textarea name="summary" rows={4} defaultValue={start.summary} maxLength={4000} /></label>
      <label className="wide">Points, one per line (up to 8)<textarea name="points" rows={5} defaultValue={start.points.join("\n")} /></label>
      <label className="wide">Built with, separated by commas<input name="stack" defaultValue={start.stack.join(", ")} /></label>
      <label className="check wide"><input type="checkbox" name="hidden" defaultChecked={start.hidden} />Hide from the site</label>
      <div className="wide row"><button className="primary">Save project</button><button type="button" className="secondary" onClick={close}>Cancel</button></div>
    </form>
  );
}

export default function Admin() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"messages" | "projects">("messages");
  const [messages, setMessages] = useState<Message[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      const [m, p] = await Promise.all([api<Message[]>("admin/messages"), api<Project[]>("admin/projects")]);
      setMessages(m);
      setProjects(p);
      setSignedIn(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setSignedIn(false);
      else setNote((e as Error).message);
    }
  }, []);
  useEffect(() => {
    document.title = "Admin, Arvindhraj R K";
    void load();
  }, [load]);

  /** Runs one change, then shows the list as the server now has it. */
  async function change(path: string, method: string, body?: unknown, done = "") {
    try {
      await api(`admin/${path}`, method, body);
      setNote(done);
      await load();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setSignedIn(false);
      setNote((e as Error).message);
      return false;
    }
  }

  function move(i: number, by: number) {
    const ids = projects.map(p => p.id);
    [ids[i], ids[i + by]] = [ids[i + by]!, ids[i]!];
    void change("projects/order", "PUT", { ids });
  }

  if (signedIn === null) return <main className="wrap login"><p role="status">{note || "Loading"}</p></main>;
  if (!signedIn) return <Login done={() => { setNote(""); void load(); }} />;

  const unread = messages.filter(m => !m.read).length;
  return (
    <main className="wrap admin">
      <div className="row spread">
        <h1>Admin</h1>
        <div className="row">
          <a className="secondary" href="/">View site</a>
          <button className="secondary" onClick={() => api("logout", "POST").then(() => setSignedIn(false), (e: Error) => setNote(e.message))}>Sign out</button>
        </div>
      </div>
      <div className="switch" role="group" aria-label="Section">
        <button aria-pressed={tab === "messages"} onClick={() => setTab("messages")}>Messages{unread > 0 && ` (${unread} new)`}</button>
        <button aria-pressed={tab === "projects"} onClick={() => setTab("projects")}>Projects</button>
      </div>
      <p role="status" className="note">{note}</p>

      {tab === "messages" && (messages.length === 0
        ? <p>No messages yet. When someone uses the contact form, their message appears here.</p>
        : <ul className="items">{messages.map(m => (
            <li key={m.id} className={m.read ? undefined : "unread"}>
              <p><b>{m.name}</b> <a href={`mailto:${m.email}`}>{m.email}</a> <time dateTime={m.created}>{new Date(m.created).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time></p>
              <p className="text">{m.text}</p>
              <div className="row">
                <button className="quiet" onClick={() => change(`messages/${m.id}`, "PUT", { read: !m.read })}>{m.read ? "Mark as new" : "Mark as read"}</button>
                <button className="quiet" onClick={() => confirm(`Delete the message from ${m.name}? This can't be undone.`) && change(`messages/${m.id}`, "DELETE", undefined, "Message deleted")}>Delete</button>
              </div>
            </li>))}
          </ul>)}

      {tab === "projects" && <>
        {editing === "new"
          ? <Editor start={EMPTY} close={() => setEditing(null)} save={async p => { if (await change("projects", "POST", p, "Project added")) setEditing(null); }} />
          : <button className="primary" onClick={() => setEditing("new")}>Add a project</button>}
        <ul className="items">{projects.map((p, i) => (
          <li key={p.id}>
            {editing === p.id
              ? <Editor start={p} close={() => setEditing(null)} save={async v => { if (await change(`projects/${p.id}`, "PUT", v, "Project saved")) setEditing(null); }} />
              : <div className="row spread">
                  <p><b>{p.title}</b> {p.kind === "research" ? "Research paper" : "Project"}{p.hidden && ", hidden"}</p>
                  <div className="row">
                    <button className="quiet" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${p.title} up`}>Up</button>
                    <button className="quiet" disabled={i === projects.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${p.title} down`}>Down</button>
                    <button className="quiet" onClick={() => setEditing(p.id)}>Edit</button>
                    <button className="quiet" onClick={() => confirm(`Delete "${p.title}"? This can't be undone. To take it off the site and keep it, edit it and choose Hide.`) && change(`projects/${p.id}`, "DELETE", undefined, "Project deleted")}>Delete</button>
                  </div>
                </div>}
          </li>))}
        </ul>
      </>}
    </main>
  );
}
