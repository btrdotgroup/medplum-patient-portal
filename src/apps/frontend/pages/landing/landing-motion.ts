import type { StyleObject } from "styletron-react";

import { size } from "./landing-theme";

type Keyframes = StyleObject["animationName"];

export const DRAW: Keyframes = { to: { strokeDashoffset: 0 } };

export const DRAW_SMALL: Keyframes = {
  from: { strokeDashoffset: 80 },
  to: { strokeDashoffset: 0 },
};

export const RISE: Keyframes = {
  from: { opacity: 0, transform: `translateX(${size.recordShift})` },
  to: { opacity: 1, transform: "none" },
};

export const FADE: Keyframes = {
  from: { opacity: 0, transform: `translateY(${size.frameLift})` },
  to: { opacity: 1, transform: "none" },
};

export const POP: Keyframes = {
  from: { transform: "scale(0)" },
  to: { transform: "scale(1)" },
};

export const TRAVEL: Keyframes = {
  from: { left: 0, opacity: 0 },
  "15%": { opacity: 1 },
  "85%": { opacity: 1 },
  to: { left: size.wireEnd, opacity: 0 },
};

export const TICK: Keyframes = {
  from: { transform: "scaleX(0)" },
  to: { transform: "scaleX(1)" },
};
