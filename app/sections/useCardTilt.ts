import { useEffect, useRef, type PointerEvent } from "react";
import { useReducedMotion } from "motion/react";

const MAX_TILT_DEG = 7;
const HOVER_LIFT_PX = -6;
const SHADOW_SHIFT_PX = 28;
/** Share of the remaining distance covered per 60 Hz frame; lower is softer. */
const POINTER_EASE = 0.14;

interface CardMotion {
  x: number;
  y: number;
  lift: number;
  targetX: number;
  targetY: number;
  targetLift: number;
  frame: number;
  lastTime: number;
}

export function useCardTilt() {
  const prefersReducedMotion = useReducedMotion();
  const cardMotions = useRef(new Map<HTMLElement, CardMotion>());

  useEffect(() => {
    const motions = cardMotions.current;
    return () => motions.forEach((state) => cancelAnimationFrame(state.frame));
  }, []);

  // Eases the card toward the pointer every frame instead of jumping to it, so
  // fast or jittery mouse movement still produces a smooth tilt.
  const animateCard = (card: HTMLElement, state: CardMotion) => {
    const step = (time: number) => {
      const elapsed = state.lastTime ? Math.min(time - state.lastTime, 50) : 1000 / 60;
      state.lastTime = time;
      const ease = 1 - Math.pow(1 - POINTER_EASE, elapsed / (1000 / 60));

      state.x += (state.targetX - state.x) * ease;
      state.y += (state.targetY - state.y) * ease;
      state.lift += (state.targetLift - state.lift) * ease;

      const settled =
        Math.abs(state.targetX - state.x) < 0.0005 &&
        Math.abs(state.targetY - state.y) < 0.0005 &&
        Math.abs(state.targetLift - state.lift) < 0.02;

      if (settled) {
        state.x = state.targetX;
        state.y = state.targetY;
        state.lift = state.targetLift;
      }

      const set = (property: string, value: string) => {
        if (card.style.getPropertyValue(property) !== value) card.style.setProperty(property, value);
      };
      set("--pointer-x", `${(state.x * 100).toFixed(2)}%`);
      set("--pointer-y", `${(state.y * 100).toFixed(2)}%`);
      if (!prefersReducedMotion) {
        set("--tilt-x", `${((0.5 - state.y) * MAX_TILT_DEG).toFixed(3)}deg`);
        set("--tilt-y", `${((state.x - 0.5) * MAX_TILT_DEG).toFixed(3)}deg`);
        set("--lift", `${state.lift.toFixed(2)}px`);
        // How far the card's layers have separated, and the shadow it casts away from the tilt.
        set("--depth", (state.lift / HOVER_LIFT_PX).toFixed(3));
        set("--shadow-x", `${((0.5 - state.x) * SHADOW_SHIFT_PX).toFixed(1)}px`);
        set("--shadow-y", `${((0.5 - state.y) * SHADOW_SHIFT_PX).toFixed(1)}px`);
      }

      if (settled) {
        state.frame = 0;
        state.lastTime = 0;
        return;
      }
      state.frame = requestAnimationFrame(step);
    };

    if (!state.frame) state.frame = requestAnimationFrame(step);
  };

  const getCardMotion = (card: HTMLElement) => {
    let state = cardMotions.current.get(card);
    if (!state) {
      state = {
        x: 0.5,
        y: 0.5,
        lift: 0,
        targetX: 0.5,
        targetY: 0.5,
        targetLift: 0,
        frame: 0,
        lastTime: 0,
      };
      cardMotions.current.set(card, state);
    }
    return state;
  };

  // Pointer events land on the stationary slot, never on the moving card inside it.
  // A lifting card would otherwise slide out from under a still pointer and lose its hover.
  const trackPointer = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;

    const slot = event.currentTarget;
    const card = slot.querySelector<HTMLElement>("[data-tilt]");
    if (!card) return;

    const rect = slot.getBoundingClientRect();
    const state = getCardMotion(card);

    state.targetX = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
    state.targetY = Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1);
    state.targetLift = prefersReducedMotion ? 0 : HOVER_LIFT_PX;
    animateCard(card, state);
  };

  const releasePointer = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;

    const card = event.currentTarget.querySelector<HTMLElement>("[data-tilt]");
    if (!card) return;

    const state = cardMotions.current.get(card);
    if (!state) return;

    state.targetX = 0.5;
    state.targetY = 0.5;
    state.targetLift = 0;
    animateCard(card, state);
  };

  return { trackPointer, releasePointer };
}
