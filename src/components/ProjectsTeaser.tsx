"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import styles from "./ProjectsTeaser.module.css";

/**
 * Light banner with a pale collage of project artwork.
 * A spot of full colour follows the mouse, or wanders across it by itself.
 */
export function ProjectsTeaser({
  href,
  kicker,
  title,
  cta,
}: {
  href: string;
  kicker: string;
  title: string;
  cta: string;
}) {
  const ref = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // With reduced motion the light stays put until the mouse moves it
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let mouse: { x: number; y: number } | null = null;
    let x = 0.7;
    let y = 0.4;
    let time = 0;
    let last = 0;
    let frame = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let goal = mouse;
      if (!goal && !calm.matches) {
        time += dt;
        const narrow = el.clientWidth < 640;
        goal = narrow
          ? { x: 0.5 + 0.36 * Math.sin(time * 0.5), y: 0.32 + 0.16 * Math.sin(time * 0.83) }
          : { x: 0.66 + 0.25 * Math.sin(time * 0.42), y: 0.48 + 0.24 * Math.sin(time * 0.71) };
      }
      if (goal) {
        const ease = 1 - Math.exp(-dt * (mouse ? 9 : 2));
        x += (goal.x - x) * ease;
        y += (goal.y - y) * ease;
      }
      el.style.setProperty("--x", `${(x * 100).toFixed(2)}%`);
      el.style.setProperty("--y", `${(y * 100).toFixed(2)}%`);
      frame = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      mouse = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    };
    const onLeave = () => {
      mouse = null;
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    });
    visibility.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <Link ref={ref} href={href} className={styles.banner}>
      <span className={styles.pale} aria-hidden="true" />
      <span className={styles.color} aria-hidden="true" />
      <span className={styles.scrim} aria-hidden="true" />
      <span className={styles.content}>
        <span className={styles.kicker}>{kicker}</span>
        <span className={styles.title}>{title}</span>
        <span className={styles.cta}>
          {cta}
          <ArrowRight size={20} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
