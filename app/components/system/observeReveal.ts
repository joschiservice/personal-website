// A row can have several counters starting from the same intersection.
const callbacks = new Map<Element, Set<() => void>>();
let observer: IntersectionObserver | undefined;

export function observeReveal(element: Element, reveal: () => void) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer?.unobserve(target);
        const pending = callbacks.get(target);
        callbacks.delete(target);
        pending?.forEach((start) => start());
      }
    },
    { rootMargin: "0px 0px -12%", threshold: 0.2 }
  );

  let pending = callbacks.get(element);
  if (!pending) {
    pending = new Set();
    callbacks.set(element, pending);
    observer.observe(element);
  }
  pending.add(reveal);

  return () => {
    pending.delete(reveal);
    if (!pending.size && callbacks.get(element) === pending) {
      callbacks.delete(element);
      observer?.unobserve(element);
    }
  };
}
