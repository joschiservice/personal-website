"use client";

import { useEffect } from "react";
import { observeReveal } from "./observeReveal";

/**
 * Adds the small amount of state CSS cannot retain on its own: metrics reveal
 * once and stay visible, and the timeline tracks the reading position.
 */
export function HomeMotionRuntime() {
  useEffect(() => {
    const root = document.documentElement;
    const metrics = Array.from(
      document.querySelectorAll<HTMLElement>("[data-motion-metric]")
    );
    const timelineStops = Array.from(
      document.querySelectorAll<HTMLElement>("[data-timeline-stop]")
    );
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const coffee = document.querySelector<HTMLElement>('#about-me [data-icon="coffee"]');
    const stopCoffee = coffee && observeCoffee(coffee);

    const cleanups = metrics.map((metric) => {
      const reveal = () => {
        metric.dataset.revealed = "true";
      };
      if (prefersReducedMotion || !("IntersectionObserver" in window)) {
        reveal();
        return;
      }
      return observeReveal(metric, reveal);
    });
    if (!prefersReducedMotion && "IntersectionObserver" in window) {
      root.dataset.motionReady = "true";
    }

    // The timeline's date blocks stick just below the nav. That sticky line is
    // the reading position: stops above it are reached, the one it falls in is
    // active, and each stop's rail fills down to it. CSS fills the rail where it can,
    // because a scroll-driven animation doesn't fall behind fast scrolling. Safari draws
    // that animation wrongly once a stop changes height, so it stays on the script.
    const isSafari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(
      navigator.userAgent
    );
    const fillRailInScript =
      !prefersReducedMotion && (isSafari || !CSS.supports("animation-timeline: view()"));
    if (isSafari) root.dataset.timelineRail = "script";
    const timeline = document.querySelector<HTMLElement>("[data-timeline-root]");
    const stopTracking = timeline && trackTimeline(timeline, timelineStops, fillRailInScript);

    return () => {
      cleanups.forEach((cleanup) => cleanup?.());
      stopTracking?.();
      stopCoffee?.();
      timelineStops.forEach((stop) => {
        stop.style.removeProperty("--rail-fill");
        delete stop.dataset.reached;
        delete stop.dataset.active;
      });
      delete root.dataset.motionReady;
      delete root.dataset.timelineRail;
    };
  }, []);

  return null;
}

// The SVG steam triggers layout on every frame. Restore its original clock
// before it re-enters view so the three paths keep their exact phase.
function observeCoffee(icon: HTMLElement) {
  if (!("IntersectionObserver" in window) || !icon.getAnimations) return;

  const paused = new Map<Animation, CSSNumberish>();
  function resume() {
    for (const [animation, startTime] of paused) {
      if (animation.playState === "paused") animation.startTime = startTime;
    }
    paused.clear();
  }

  const observer = new IntersectionObserver((entries) => {
    if (entries.at(-1)?.isIntersecting) {
      resume();
      return;
    }
    for (const animation of icon.getAnimations({ subtree: true })) {
      if (animation.playState !== "running" || animation.startTime === null) continue;
      paused.set(animation, animation.startTime);
      animation.pause();
    }
  }, { rootMargin: "200px 0px" });

  observer.observe(icon);
  return () => {
    observer.disconnect();
    resume();
  };
}

function trackTimeline(timeline: HTMLElement, stops: HTMLElement[], fillRail: boolean) {
  let frame = 0;
  let readingLine = 0;
  let geometry: { stop: HTMLElement; top: number; height: number; railStart: number }[] = [];

  function update() {
    frame = 0;
    // Keep one live anchor so content shifting above the timeline cannot move the rail.
    const top = timeline.getBoundingClientRect().top;
    const line = readingLine - top;
    for (const entry of geometry) {
      const { stop, height, railStart } = entry;
      const offset = line - entry.top;
      const reached = String(offset >= railStart);
      const active = String(offset >= 0 && offset < height);
      if (stop.dataset.reached !== reached) stop.dataset.reached = reached;
      if (stop.dataset.active !== active) stop.dataset.active = active;
      if (fillRail) {
        const fill = Math.min(Math.max(offset - railStart, 0), height - railStart) + "px";
        if (stop.style.getPropertyValue("--rail-fill") !== fill) {
          stop.style.setProperty("--rail-fill", fill);
        }
      }
    }
  }

  function measure() {
    readingLine = getReadingLine(stops[0]);
    const origin = timeline.getBoundingClientRect().top;
    geometry = stops.map((stop) => {
      const { top, height } = stop.getBoundingClientRect();
      const railStart = Number.parseFloat(getComputedStyle(stop).getPropertyValue("--rail-start")) || 0;
      return { stop, top: top - origin, height, railStart };
    });
    cancelAnimationFrame(frame);
    update();
  }

  function onScroll() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  // Disclosures change stop heights throughout their transition, even without scrolling.
  const resize = new ResizeObserver(measure);
  stops.forEach((stop) => resize.observe(stop, { box: "border-box" }));
  window.addEventListener("resize", measure);
  measure();

  const visibility = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        if (entries.at(-1)?.isIntersecting) {
          window.addEventListener("scroll", onScroll, { passive: true });
        } else {
          window.removeEventListener("scroll", onScroll);
        }
        onScroll();
      }, { rootMargin: "300px 0px" })
    : null;
  if (visibility) visibility.observe(timeline);
  else window.addEventListener("scroll", onScroll, { passive: true });

  return () => {
    visibility?.disconnect();
    resize.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", measure);
    window.removeEventListener("scroll", onScroll);
  };
}

function getReadingLine(stop: HTMLElement | undefined) {
  const fallback = window.innerHeight * 0.3;
  const marker = stop?.querySelector<HTMLElement>("[data-timeline-marker]");
  const when = marker?.parentElement;
  if (!marker || !when) return fallback;

  const styles = getComputedStyle(when);
  if (styles.position !== "sticky") return fallback;

  // Sticky top plus the marker's offset inside the date block.
  return Number.parseFloat(styles.top) + marker.offsetTop + marker.offsetHeight / 2;
}
