import { Block } from "baseui/block";
import type { FC } from "react";

import { landingTheme } from "./landing-theme";

const { colors } = landingTheme;

const BrandMark: FC = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
    <rect width="28" height="28" rx="6" fill={colors.contentPrimary} />
    <path
      d="M14 7v14M7 14h14"
      stroke={colors.contentInversePrimary}
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

export const BrandName: FC<{ isSmall?: boolean }> = ({ isSmall = false }) => (
  <Block
    as="span"
    display="grid"
    gridAutoFlow="column"
    alignItems="center"
    gridColumnGap="landingSpace10"
    font={isSmall ? "landingBrandSmall" : "landingBrand"}
    color="contentPrimary"
    whiteSpace="nowrap"
  >
    <BrandMark />
    <span>Patient portal</span>
  </Block>
);
