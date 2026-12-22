import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { campus, network } from "./scenes";

/** A 3D model the visitor can turn. It draws only while on screen, and shows `fallback` where 3D is not available. */
export default function Model({ name, label, fallback }: { name: "campus" | "network"; label: string; fallback: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    const model = name === "campus" ? campus() : network();
    const scene = new THREE.Scene();
    scene.add(model.root, new THREE.HemisphereLight("#ffffff", "#c6dbd3", 2.1));
    const sun = new THREE.DirectionalLight("#ffffff", 2.2);
    sun.position.set(-5, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, far: 40 });
    scene.add(sun);
    renderer.shadowMap.enabled = true;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.prepend(renderer.domElement);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    camera.position.set(...model.from).multiplyScalar(2);
    const lookY = name === "campus" ? 1.5 : 0.2;
    camera.position.y += lookY;
    camera.lookAt(0, lookY, 0);

    const tags = model.labels.map(l => {
      const span = document.createElement("span");
      span.textContent = l.text;
      span.ariaHidden = "true";
      el.append(span);
      return { span, at: l.at };
    });

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let turn = model.turn, target = model.turn, seconds = still ? 3.4 : 0, last = 0, frame = 0, visible = false;
    let width = 1, height = 1;
    const point = new THREE.Vector3();

    function draw() {
      model.root.rotation.y = turn;
      model.update(seconds);
      renderer.render(scene, camera);
      for (const { span, at } of tags) {
        point.copy(at).applyMatrix4(model.root.matrixWorld).project(camera);
        const half = span.offsetWidth / 2 + 6;
        const x = Math.min(width - half, Math.max(half, (point.x + 1) / 2 * width));
        span.style.transform = `translate(${x}px, ${(1 - point.y) / 2 * height}px) translate(-50%, -50%)`;
      }
    }
    function tick(now: number) {
      frame = 0;
      const step = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!still) seconds += step;
      turn += (target - turn) * (still ? 1 : Math.min(1, step * 10));
      draw();
      if (visible && !still) frame = requestAnimationFrame(tick);
    }
    const wake = () => { if (!frame && visible) { last = performance.now(); frame = requestAnimationFrame(tick); } };

    const resize = new ResizeObserver(() => {
      width = el.clientWidth;
      height = el.clientHeight;
      renderer.setSize(width, height);
      camera.right = model.width / 2;
      camera.left = -camera.right;
      camera.top = camera.right * height / width;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      draw();
    });
    resize.observe(el);
    const watch = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; wake(); });
    watch.observe(el);

    // Sideways drags turn the model; up and down still scrolls the page on a phone.
    let from: number | null = null;
    const down = (e: PointerEvent) => { from = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (from === null) return;
      target += (e.clientX - from) * 0.008;
      from = e.clientX;
      wake();
    };
    const up = () => { from = null; };
    const key = (e: KeyboardEvent) => {
      const way = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (!way) return;
      e.preventDefault();
      target += way * 0.25;
      wake();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("keydown", key);

    return () => {
      cancelAnimationFrame(frame);
      visible = false;
      resize.disconnect();
      watch.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("keydown", key);
      tags.forEach(t => t.span.remove());
      scene.traverse(o => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      sun.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [name]);

  if (failed) return <>{fallback}</>;
  return (
    <>
      <div className="model" ref={box} tabIndex={0} role="img" aria-label={`${label}. Use the left and right arrow keys to turn the model.`} />
      <p className="hint">Drag sideways to turn the model</p>
    </>
  );
}
