"use client";

import { useEffect, useRef } from "react";

/**
 * Barre de défilement de la page, posée par-dessus le contenu sur un fond transparent.
 * La barre native de Chrome/Edge occupe sa propre bande (fond opaque) : elle est masquée
 * dans globals.css et remplacée par ce curseur fin, déplaçable à la souris.
 */
export function ScrollIndicator() {
  const rail = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let hideTimer = 0;

    const update = () => {
      frame = 0;
      if (!rail.current || !thumb.current) return;
      const view = window.innerHeight;
      const total = root.scrollHeight;
      const scrollable = total > view + 1;
      rail.current.hidden = !scrollable;
      if (!scrollable) return;
      const height = Math.max(48, (view / total) * view);
      const top = (window.scrollY / (total - view)) * (view - height);
      thumb.current.style.height = `${height}px`;
      thumb.current.style.transform = `translateY(${top}px)`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onScroll = () => {
      schedule();
      rail.current?.classList.add("is-active");
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => rail.current?.classList.remove("is-active"), 900);
    };

    // Glisser le curseur fait défiler la page.
    let dragStart: { y: number; scroll: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      event.preventDefault();
      thumb.current?.setPointerCapture(event.pointerId);
      dragStart = { y: event.clientY, scroll: window.scrollY };
      rail.current?.classList.add("is-dragging");
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragStart || !thumb.current) return;
      const view = window.innerHeight;
      const ratio = (root.scrollHeight - view) / (view - thumb.current.offsetHeight);
      window.scrollTo({ top: dragStart.scroll + (event.clientY - dragStart.y) * ratio, behavior: "instant" });
    };
    const onPointerUp = () => {
      dragStart = null;
      rail.current?.classList.remove("is-dragging");
    };

    const node = thumb.current;
    node?.addEventListener("pointerdown", onPointerDown);
    node?.addEventListener("pointermove", onPointerMove);
    node?.addEventListener("pointerup", onPointerUp);
    node?.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    update();

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(hideTimer);
      node?.removeEventListener("pointerdown", onPointerDown);
      node?.removeEventListener("pointermove", onPointerMove);
      node?.removeEventListener("pointerup", onPointerUp);
      node?.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", schedule);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={rail} className="page-scrollbar" aria-hidden="true" hidden>
      <div ref={thumb} className="page-scrollbar-thumb" />
    </div>
  );
}
