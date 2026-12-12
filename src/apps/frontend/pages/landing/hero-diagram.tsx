import { Block } from "baseui/block";
import type { FC } from "react";

import HeroRecordCard from "./hero-record-card";
import LandingIcon from "./landing-icon";
import { EXAMPLE_RECORDS, EXAMPLE_SOURCES } from "./landing-content";
import { landingTheme, SOURCE_SHADES } from "./landing-theme";
import useMotionAllowed from "./motion-allowed.hook";
import SourceBadge from "./source-badge";
import findShadeIndex from "./source-shade";

const { colors, typography } = landingTheme;
const FONT_FAMILY = typography.landingBody.fontFamily;
const SOURCE_TOPS = [36, 140, 244, 348];
const WIRE_LENGTH = 340;

const WIRES = SOURCE_TOPS.map(
  (top, index) =>
    `M196 ${top + 28} C 262 ${top + 28}, 268 ${126 + index * 76}, 334 ${126 + index * 76}`,
);

const shadeOf = (source: string) =>
  colors[SOURCE_SHADES[findShadeIndex(source)]];

const HeroWires: FC = () => {
  const isMotionAllowed = useMotionAllowed();
  return (
    <>
      {WIRES.map((wire, index) => (
        <path
          key={wire}
          d={wire}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.55"
          stroke={shadeOf(EXAMPLE_SOURCES[index])}
          strokeDasharray={isMotionAllowed ? WIRE_LENGTH : undefined}
          strokeDashoffset={isMotionAllowed ? WIRE_LENGTH : undefined}
        >
          {isMotionAllowed && (
            <animate
              attributeName="stroke-dashoffset"
              from={WIRE_LENGTH}
              to="0"
              dur="1.2s"
              begin={`${index * 0.15}s`}
              fill="freeze"
            />
          )}
        </path>
      ))}
      {isMotionAllowed &&
        WIRES.map((wire, index) => (
          <circle
            key={`pulse-${wire}`}
            r="5"
            fill={shadeOf(EXAMPLE_SOURCES[index])}
          >
            <animateMotion
              dur="2.6s"
              repeatCount="indefinite"
              begin={`${index * 0.55}s`}
              path={wire}
            />
          </circle>
        ))}
    </>
  );
};

const HeroFlow: FC = () => (
  <Block display={["none", "block"]}>
    <svg
      width="100%"
      viewBox="0 0 600 420"
      overflow="visible"
      aria-hidden="true"
    >
      <HeroWires />
      {EXAMPLE_SOURCES.map((source, index) => (
        <g key={source} transform={`translate(0 ${SOURCE_TOPS[index]})`}>
          <rect
            width="196"
            height="56"
            rx="10"
            fill={colors.backgroundPrimary}
            stroke={colors.borderOpaque}
          />
          <circle
            cx="28"
            cy="28"
            r="9"
            fill={shadeOf(source)}
            stroke={colors.contentPrimary}
            strokeWidth="1.5"
          />
          <text
            x="48"
            y="33"
            fontFamily={FONT_FAMILY}
            fontSize="14"
            fontWeight="600"
            fill={colors.contentPrimary}
          >
            {source}
          </text>
        </g>
      ))}
      <HeroRecordCard />
    </svg>
  </Block>
);

const HeroFlowForSmallScreens: FC = () => (
  <Block display={["grid", "none"]} gridGap="landingSpace12" aria-hidden="true">
    <Block display="flex" flexWrap gridGap="landingSpace8">
      {EXAMPLE_SOURCES.map((source) => (
        <SourceBadge key={source} source={source} />
      ))}
    </Block>
    <Block color="contentSecondary">
      <LandingIcon name="arrow" size={22} />
    </Block>
    <Block
      display="grid"
      gridGap="landingSpace8"
      backgroundColor="contentPrimary"
      color="contentInversePrimary"
      font="landingDrawingRowSmall"
      padding="landingSpace14"
    >
      <b>Your record</b>
      {EXAMPLE_RECORDS.map((record) => (
        <Block
          key={record.kind}
          display="flex"
          flexWrap
          alignItems="center"
          justifyContent="space-between"
          gridGap="landingSpace8"
          backgroundColor="landingDarkSurface"
          padding="landingSpace10"
        >
          {record.kind}
          <SourceBadge source={record.source} />
        </Block>
      ))}
    </Block>
  </Block>
);

const ShadeKey: FC = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <path d="M5 5V0A5 5 0 0 1 10 5Z" fill={colors.landingSourceShade0} />
    <path d="M5 5H10A5 5 0 0 1 5 10Z" fill={colors.contentSecondary} />
    <path d="M5 5V10A5 5 0 0 1 0 5Z" fill={colors.landingSourceShade2} />
    <path d="M5 5H0A5 5 0 0 1 5 0Z" fill={colors.landingSourceShade4} />
  </svg>
);

const HeroDiagram: FC = () => (
  <Block
    as="figure"
    margin="0"
    maxWidth={["none", "none", "landingHeroFigure", "none"]}
    aria-labelledby="hero-figure-caption"
  >
    <HeroFlow />
    <HeroFlowForSmallScreens />
    <Block
      as="figcaption"
      id="hero-figure-caption"
      display="grid"
      gridTemplateColumns="max-content minmax(0, 1fr)"
      alignItems="baseline"
      gridColumnGap="landingSpace8"
      font="landingSmall"
      color="contentSecondary"
      marginTop="landingSpace14"
      maxWidth="landingCaptionWidth"
    >
      <ShadeKey /> Four example sources, one record. Each record keeps the badge
      of the clinic or lab it came from.
    </Block>
  </Block>
);

export default HeroDiagram;
