import { styled } from "baseui";
import type { FC } from "react";

import { color } from "./landing-theme";

const MarkDrawing = styled("svg", { flex: "none" });

const BrandMark: FC = () => (
  <MarkDrawing width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
    <rect width="28" height="28" rx="6" fill={color.ink} />
    <path
      d="M14 7v14M7 14h14"
      stroke={color.white}
      strokeWidth="3"
      strokeLinecap="round"
    />
  </MarkDrawing>
);

export const BrandName: FC = () => (
  <>
    <BrandMark />
    <span>Patient portal</span>
  </>
);
