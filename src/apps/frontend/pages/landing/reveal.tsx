import { styled } from "baseui";
import type { FC, PropsWithChildren } from "react";

import { media, motion, size } from "./landing-theme";
import useRevealOnScroll, { type RevealState } from "./reveal-on-scroll.hook";

const RevealFrame = styled<"div", { $revealState: RevealState }>(
  "div",
  ({ $revealState }) => ({
    [media.motion]: {
      transition: `opacity ${motion.reveal} ease, transform ${motion.reveal} ${motion.easeOut}`,
      ...($revealState === "hidden"
        ? { opacity: 0, transform: `translateY(${size.revealLift})` }
        : {}),
    },
  }),
);

const Reveal: FC<PropsWithChildren> = ({ children }) => {
  const { reference, revealState } = useRevealOnScroll<HTMLDivElement>();
  return (
    <RevealFrame
      ref={reference}
      $revealState={revealState}
      data-reveal={revealState}
    >
      {children}
    </RevealFrame>
  );
};

export default Reveal;
