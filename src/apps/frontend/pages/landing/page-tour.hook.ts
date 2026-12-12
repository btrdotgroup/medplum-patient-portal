import { useEffect, useReducer, useState } from "react";

import {
  TOUR_PROGRESS_TICK_MILLISECONDS,
  TOUR_STEP_MILLISECONDS,
} from "./landing-theme";
import useMotionAllowed from "./motion-allowed.hook";

interface TourPosition {
  activeIndex: number;
  elapsedMilliseconds: number;
}

type TourMove = { type: "tick" } | { type: "choose"; index: number };

const moveTour =
  (pageCount: number) =>
  (position: TourPosition, move: TourMove): TourPosition => {
    if (move.type === "choose") {
      return { activeIndex: move.index, elapsedMilliseconds: 0 };
    }
    const elapsedMilliseconds =
      position.elapsedMilliseconds + TOUR_PROGRESS_TICK_MILLISECONDS;
    return elapsedMilliseconds >= TOUR_STEP_MILLISECONDS
      ? {
          activeIndex: (position.activeIndex + 1) % pageCount,
          elapsedMilliseconds: 0,
        }
      : { ...position, elapsedMilliseconds };
  };

const usePageTour = (pageCount: number) => {
  const isMotionAllowed = useMotionAllowed();
  const [{ activeIndex, elapsedMilliseconds }, dispatchMove] = useReducer(
    moveTour(pageCount),
    { activeIndex: 0, elapsedMilliseconds: 0 },
  );
  const [isHeld, setIsHeld] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const isPlaying = isMotionAllowed && !isHeld && !isHovered;

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const interval = setInterval(
      () => dispatchMove({ type: "tick" }),
      TOUR_PROGRESS_TICK_MILLISECONDS,
    );
    return () => clearInterval(interval);
  }, [isPlaying]);

  return {
    activeIndex,
    isHeld,
    isMotionAllowed,
    isPlaying,
    progressPercent: (elapsedMilliseconds / TOUR_STEP_MILLISECONDS) * 100,
    choosePage: (index: number) => {
      dispatchMove({ type: "choose", index });
      setIsHeld(true);
    },
    holdTour: () => setIsHeld(true),
    pauseWhileHovered: () => setIsHovered(true),
    resumeAfterHover: () => setIsHovered(false),
    toggleTour: () => setIsHeld((wasHeld) => !wasHeld),
  };
};

export default usePageTour;
