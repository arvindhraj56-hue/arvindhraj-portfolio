import { useEffect, useRef, useState } from "react";

/* One dot for each normal connection wrongly flagged as an attack, from the intrusion detection paper. */
const BEFORE = 1093;
const AFTER = 115;
const COLS = 38;
const ROWS = Math.ceil(BEFORE / COLS);
const DURATION = 1500;
const BAND = 40;

// A fixed shuffle: each dot's place in the order they switch off. The last 115 stay on.
const ORDER = (() => {
  const a = Array.from({ length: BEFORE }, (_, i) => i);
  let seed = 7;
  for (let i = a.length - 1; i > 0; i--) {
    seed = (seed * 48271) % 2147483647;
    const j = seed % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
})();

function draw(canvas: HTMLCanvasElement, off: number) {
  const width = canvas.clientWidth;
  const ratio = window.devicePixelRatio || 1;
  const cell = width / COLS;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(cell * ROWS * ratio);
  const c = canvas.getContext("2d")!;
  // Dots shrink over a short band. It runs past the end so that exactly 115 are left, all full size.
  const edge = off * (1 + BAND / (BEFORE - AFTER));
  c.scale(ratio, ratio);
  for (let i = 0; i < BEFORE; i++) {
    const on = ORDER[i]! >= BEFORE - AFTER ? 1 : Math.min(1, Math.max(0, (ORDER[i]! - edge) / BAND + 1));
    const x = ((i % COLS) + 0.5) * cell;
    const y = (Math.floor(i / COLS) + 0.5) * cell;
    c.fillStyle = "#d5e0dc";
    c.beginPath();
    c.arc(x, y, cell * 0.17, 0, 7);
    c.fill();
    if (on > 0) {
      c.fillStyle = "#e8491d";
      c.beginPath();
      c.arc(x, y, cell * 0.36 * on, 0, 7);
      c.fill();
    }
  }
}

export default function FalseAlarms() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const off = useRef(0); // how many dots have switched off
  const [ours, setOurs] = useState(false);
  const [count, setCount] = useState(BEFORE);

  // Shows the baseline first, then switches once on its own.
  useEffect(() => {
    const t = setTimeout(() => setOurs(true), 1100);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const from = off.current;
    const to = ours ? BEFORE - AFTER : 0;
    const show = (value: number) => {
      off.current = value;
      if (canvas.current) draw(canvas.current, value);
      setCount(BEFORE - Math.round(value));
    };
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return show(to);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / DURATION));
      show(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ours]);

  useEffect(() => {
    const ro = new ResizeObserver(() => canvas.current && draw(canvas.current, off.current));
    ro.observe(canvas.current!);
    return () => ro.disconnect();
  }, []);

  return (
    <figure className="alarms">
      <div className="alarms-top">
        <p className="alarms-count">
          <strong>{count.toLocaleString("en-IN")}</strong> false alarms
        </p>
        <div className="switch" role="group" aria-label="Which model to show">
          <button aria-pressed={!ours} onClick={() => setOurs(false)}>Baseline</button>
          <button aria-pressed={ours} onClick={() => setOurs(true)}>Our method</button>
        </div>
      </div>
      <canvas ref={canvas} style={{ aspectRatio: `${COLS} / ${ROWS}` }} role="img"
        aria-label="1,093 dots, one for each false alarm from the baseline model. With our method 115 remain." />
      <figcaption>
        Each dot is normal network traffic wrongly flagged as an attack. Choosing better input features cut
        1,093 of them to 115 on the NSL-KDD test split. <a href="#research">Read about the research</a>
      </figcaption>
    </figure>
  );
}
