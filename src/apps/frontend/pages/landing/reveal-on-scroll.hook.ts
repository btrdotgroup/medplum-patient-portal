import { useEffect, useRef, useState } from "react";

export type RevealState = "waiting" | "hidden" | "shown";

const REVEAL_THRESHOLD = 0.12;
const IN_VIEW_SHARE = 0.92;

const isRevealedAtOnce = (element: HTMLElement) =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  element.getBoundingClientRect().top < window.innerHeight * IN_VIEW_SHARE;

const useRevealOnScroll = <Revealed extends HTMLElement>() => {
  const reference = useRef<Revealed>(null);
  const [revealState, setRevealState] = useState<RevealState>("waiting");

  useEffect(() => {
    const element = reference.current;
    if (element === null || isRevealedAtOnce(element)) {
      setRevealState("shown");
      return;
    }
    setRevealState("hidden");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealState("shown");
          observer.disconnect();
        }
      },
      { threshold: REVEAL_THRESHOLD, rootMargin: "0px 0px -6% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { reference, revealState };
};

export default useRevealOnScroll;
