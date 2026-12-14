import { useEffect, useState } from "react";

import useFullyInView from "./fully-in-view.hook";
import { TOUR_STEP_MILLISECONDS } from "./landing-theme";
import useMotionAllowed from "./motion-allowed.hook";

const usePageTour = (pageCount: number, areTabsInRow: boolean) => {
  const isMotionAllowed = useMotionAllowed();
  const { isFullyInView, observeElement } = useFullyInView();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHeld, setIsHeld] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const canMoveWithoutScrollingPage = !areTabsInRow || isFullyInView;
  const isPlaying =
    isMotionAllowed && canMoveWithoutScrollingPage && !isHeld && !isHovered;

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const interval = setInterval(
      () => setActiveIndex((index) => (index + 1) % pageCount),
      TOUR_STEP_MILLISECONDS,
    );
    return () => clearInterval(interval);
  }, [isPlaying, pageCount]);

  return {
    activeIndex,
    isHeld,
    isMotionAllowed,
    choosePage: (index: number) => {
      setActiveIndex(index);
      setIsHeld(true);
    },
    holdTour: () => setIsHeld(true),
    observeTabList: observeElement,
    pauseWhileHovered: () => setIsHovered(true),
    resumeAfterHover: () => setIsHovered(false),
    toggleTour: () => setIsHeld((wasHeld) => !wasHeld),
  };
};

export default usePageTour;
