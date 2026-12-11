import { styled } from "baseui";
import type { StyleObject } from "styletron-react";
import type { ButtonOverrides } from "baseui/button";

import { RouterLink } from "../../components";
import { color, media, motion, size, text } from "./landing-theme";

export const corners = (radius: string): StyleObject => ({
  borderTopLeftRadius: radius,
  borderTopRightRadius: radius,
  borderBottomLeftRadius: radius,
  borderBottomRightRadius: radius,
});

export const padding = (vertical: string, horizontal: string): StyleObject => ({
  paddingTop: vertical,
  paddingBottom: vertical,
  paddingLeft: horizontal,
  paddingRight: horizontal,
});

export const border = (width: string, lineColor: string): StyleObject => ({
  borderTopWidth: width,
  borderRightWidth: width,
  borderBottomWidth: width,
  borderLeftWidth: width,
  borderTopStyle: "solid",
  borderRightStyle: "solid",
  borderBottomStyle: "solid",
  borderLeftStyle: "solid",
  borderTopColor: lineColor,
  borderRightColor: lineColor,
  borderBottomColor: lineColor,
  borderLeftColor: lineColor,
});

const focusOutline = (ringColor: string): StyleObject => ({
  outline: `${size.outline} solid ${ringColor}`,
  outlineOffset: "2px",
  ...corners("4px"),
});

export const focusRing = (ringColor: string = color.ink): StyleObject => ({
  ":focus-visible": focusOutline(ringColor),
});

interface ButtonStates {
  fill: string;
  hover: string;
  ringColor?: string;
  shadow?: string;
}

export const buttonStates = ({
  fill,
  hover,
  ringColor = color.ink,
  shadow = "none",
}: ButtonStates): StyleObject => ({
  backgroundColor: fill,
  boxShadow: shadow,
  ":hover": { backgroundColor: hover },
  "@media (hover: hover)": { ":hover": { boxShadow: shadow } },
  ":active": { backgroundColor: hover, boxShadow: shadow },
  ":focus-visible": {
    ...focusOutline(ringColor),
    boxShadow: shadow,
  },
});

export const centered: StyleObject = {
  display: "grid",
  placeItems: "center",
};

const EVERY_PART_OF_THE_PAGE = ":where(*) *";
const BORDER_BOX = { boxSizing: "border-box" } as const;

export const LandingRoot = styled("div", {
  ...BORDER_BOX,
  [EVERY_PART_OF_THE_PAGE]: BORDER_BOX,
  [`${EVERY_PART_OF_THE_PAGE}::before`]: BORDER_BOX,
  [`${EVERY_PART_OF_THE_PAGE}::after`]: BORDER_BOX,
  ...text.body,
  color: color.ink,
  backgroundColor: color.white,
  overflowX: "clip",
  WebkitFontSmoothing: "antialiased",
});

export const Brand = styled<"a", { $isSmall?: boolean }>(
  "a",
  ({ $isSmall = false }) => ({
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
    color: color.ink,
    textDecoration: "none",
    ...($isSmall ? text.brandSmall : text.brand),
    ...focusRing(),
  }),
);

export const PageWidth = styled("div", {
  width: "100%",
  maxWidth: size.pageWidth,
  marginLeft: "auto",
  marginRight: "auto",
  paddingLeft: size.gutter,
  paddingRight: size.gutter,
  [media.tablet]: {
    paddingLeft: size.gutterTablet,
    paddingRight: size.gutterTablet,
  },
  [media.smallest]: {
    paddingLeft: size.gutterSmallest,
    paddingRight: size.gutterSmallest,
  },
});

export const Section = styled<"section", { $isGray?: boolean }>(
  "section",
  ({ $isGray = false }) => ({
    paddingTop: size.sectionPadding,
    paddingBottom: size.sectionPadding,
    scrollMarginTop: size.headerHeight,
    backgroundColor: $isGray ? color.gray50 : "transparent",
    [media.tablet]: {
      paddingTop: size.sectionPaddingTablet,
      paddingBottom: size.sectionPaddingTablet,
    },
  }),
);

export const SectionHead = styled("div", { marginBottom: "40px" });

export const SectionHeading = styled<"h2", { $isInverse?: boolean }>(
  "h2",
  ({ $isInverse = false }) => ({
    ...text.sectionHeading,
    letterSpacing: "-0.02em",
    textWrap: "balance",
    marginTop: 0,
    marginBottom: 0,
    color: $isInverse ? color.white : color.ink,
  }),
);

export const SectionSubheading = styled("p", {
  ...text.subheading,
  textWrap: "pretty",
  color: color.secondary,
  marginTop: "10px",
  marginBottom: 0,
});

export const Eyebrow = styled<"p", { $isInverse?: boolean }>(
  "p",
  ({ $isInverse = false }) => ({
    ...text.label,
    color: $isInverse ? color.darkMuted : color.secondary,
    marginTop: 0,
    marginBottom: "20px",
  }),
);

export const PlainList = styled("ul", {
  listStyleType: "none",
  marginTop: 0,
  marginBottom: 0,
  paddingLeft: 0,
  paddingRight: 0,
  paddingTop: 0,
  paddingBottom: 0,
});

type ButtonLook = "primary" | "secondary";

const BUTTON_COLORS = {
  primary: { fill: color.ink, hover: color.inkHover, ink: color.white },
  secondary: { fill: color.gray100, hover: color.gray200, ink: color.ink },
} as const;

const buttonColors = (look: ButtonLook): StyleObject => {
  const { fill, hover, ink } = BUTTON_COLORS[look];
  return { color: ink, ...buttonStates({ fill, hover }) };
};

const BUTTON_BASE: StyleObject = {
  gap: "8px",
  minHeight: "48px",
  ...padding("0", "20px"),
  ...corners(size.radius),
  ...text.button,
  textDecoration: "none",
  transitionDuration: motion.quick,
  transitionTimingFunction: "ease",
};

interface ButtonLookOptions {
  look: ButtonLook;
  isSmall?: boolean;
  isFullWidth?: boolean;
  isFlexibleOnPhones?: boolean;
  isRouterLink?: boolean;
}

export const landingButton = ({
  isFlexibleOnPhones = false,
  isFullWidth = false,
  isRouterLink = false,
  isSmall = false,
  look,
}: ButtonLookOptions): ButtonOverrides => ({
  BaseButton: {
    props: isRouterLink ? { $as: RouterLink } : {},
    style: {
      ...BUTTON_BASE,
      ...buttonColors(look),
      ...(isSmall
        ? { minHeight: "40px", ...padding("0", "16px"), ...text.buttonSmall }
        : {}),
      ...(isFullWidth ? { width: "100%" } : {}),
      ...(isFlexibleOnPhones ? { [media.phone]: { flex: "1 1 auto" } } : {}),
    },
  },
});
