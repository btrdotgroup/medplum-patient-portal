import { useState } from "react";

import useMotionAllowed from "./motion-allowed.hook";

const usePageTour = (pageCount: number) => {
  const isMotionAllowed = useMotionAllowed();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHeld, setIsHeld] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  return {
    activeIndex,
    isHeld,
    isMotionAllowed,
    isPlaying: isMotionAllowed && !isHeld && !isHovered,
    choosePage: (index: number) => {
      setActiveIndex(index);
      setIsHeld(true);
    },
    holdTour: () => setIsHeld(true),
    pauseWhileHovered: () => setIsHovered(true),
    resumeAfterHover: () => setIsHovered(false),
    showNextPage: () => setActiveIndex((index) => (index + 1) % pageCount),
    toggleTour: () => setIsHeld((wasHeld) => !wasHeld),
  };
};

export default usePageTour;
