import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { file, type Figure, type Row, type Shot } from "./api";

// The 3D code is large, so it loads only when a model is close to the screen.
const Model = lazy(() => import("./Model"));

function Near({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: "600px" });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  const space = <div className="model" />;
  return <div ref={ref}>{near ? <Suspense fallback={space}>{children}</Suspense> : space}</div>;
}

/** Pictures from the paper or slides. A click opens the full size. */
export function Shots({ images }: { images: Shot[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Shot | null>(null);
  return (
    <>
      <ul className="shots">
        {images.map(s => (
          <li key={s.src}>
            <button onClick={() => { setOpen(s); dialog.current?.showModal(); }} aria-label={`Enlarge: ${s.caption}`}>
              <img src={file(s.src)} alt={s.alt} loading="lazy" />
            </button>
            <p>{s.caption}</p>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className="viewer" aria-label={open?.caption} onClick={e => e.target === e.currentTarget && e.currentTarget.close()}>
        {open && <div><img src={file(open.src)} alt={open.alt} /><div className="row spread"><p>{open.caption}</p><button className="secondary" onClick={() => dialog.current?.close()}>Close</button></div></div>}
      </dialog>
    </>
  );
}

function Bars({ rows }: { rows: Row[] }) {
  const top = Math.max(...rows.map(r => r.value));
  return (
    <dl className="bars">
      {rows.map(r => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd><i style={{ width: `${(r.value / top) * 100}%` }} /><span>{r.value.toFixed(2)}</span></dd>
        </div>
      ))}
    </dl>
  );
}

function Scale({ rows, min, max }: { rows: Row[]; min: number; max: number }) {
  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`;
  const ticks = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div className="scale">
      <dl>
        {rows.map(r => (
          <div key={r.label} className={r.ours ? "ours" : undefined}>
            <dt>{r.label}</dt>
            <dd><span>{r.value.toFixed(2)}</span><div className="track"><i style={{ left: at(r.value) }} /></div></dd>
          </div>
        ))}
      </dl>
      <div className="ticks" aria-hidden="true">{ticks.map(t => <span key={t} style={{ left: at(t) }}>{t}</span>)}</div>
    </div>
  );
}

function Steps({ rows }: { rows: Row[] }) {
  const top = Math.max(...rows.map(r => r.value));
  return (
    <ol className="steps">
      {rows.map((r, i) => (
        <li key={r.label} className={i === rows.length - 1 ? "ours" : undefined}>
          <div><b>{r.value}</b><i style={{ height: `${(r.value / top) * 10}rem` }} /></div>
          <span>{r.label}</span>
        </li>
      ))}
    </ol>
  );
}

function Metrics({ rows, total }: { rows: Row[]; total: number }) {
  return (
    <dl className="metrics">
      {rows.map(r => (
        <div key={r.label} className={r.ours ? "ours" : undefined}>
          <dt>{r.label} <span>({r.value})</span></dt>
          <dd>
            <div aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < r.value ? "on" : undefined} />)}</div>
            <b>{r.result}</b>
          </dd>
        </div>
      ))}
    </dl>
  );
}

const NODES = [[52, 62], [70, 214], [176, 34], [330, 44], [418, 128], [368, 236], [190, 250]] as const;

function Lora() {
  return (
    <svg className="lora" viewBox="0 0 470 280" role="img" aria-label="Seven sensor nodes around one gateway, each linked by radio">
      {[46, 82, 118].map(r => <circle key={r} cx="235" cy="142" r={r} className="wave" />)}
      {NODES.map(([x, y]) => <line key={`${x}`} x1={x} y1={y} x2="235" y2="142" />)}
      {NODES.map(([x, y]) => <circle key={`${x}`} cx={x} cy={y} r="9" className="node" />)}
      <circle cx="235" cy="142" r="19" className="gateway" />
      <text x="235" y="184" textAnchor="middle">Gateway</text>
      <text x="52" y="90" textAnchor="middle">Sensor</text>
    </svg>
  );
}

export default function FigureView({ figure }: { figure: Figure }) {
  if (figure.type === "image")
    return (
      <figure className="figure">
        <a href={file(figure.href)} target="_blank" rel="noreferrer">
          <img src={file(figure.src)} alt={figure.alt} width={1200} height={848} loading="lazy" />
          <span className="figcaption">{figure.caption}</span>
        </a>
      </figure>
    );
  return (
    <figure className="figure">
      <figcaption className="figcaption">{figure.caption}</figcaption>
      {figure.type === "bars" && <Bars rows={figure.rows} />}
      {figure.type === "steps" && <Steps rows={figure.rows} />}
      {figure.type === "scale" && <Scale rows={figure.rows} min={figure.min} max={figure.max} />}
      {figure.type === "metrics" && <Metrics rows={figure.rows} total={figure.total} />}
      {figure.type === "lora" && <Near><Model name="campus" label="A model campus with seven sensors sending readings to one gateway" fallback={<Lora />} /></Near>}
      {figure.type === "network" && <Near><Model name="network" label="A model of the CNN: ten inputs, two inception blocks, then layers narrowing to 11 classes" fallback={<Steps rows={figure.rows} />} /></Near>}
    </figure>
  );
}
