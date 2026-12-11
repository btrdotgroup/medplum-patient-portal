import { styled, withStyle } from "baseui";
import type { FC } from "react";

import HeroRecordCard from "./hero-record-card";
import LandingIcon from "./landing-icon";
import { EXAMPLE_RECORDS, EXAMPLE_SOURCES } from "./landing-content";
import { DRAW } from "./landing-motion";
import useMotionAllowed from "./motion-allowed.hook";
import { color, media, motion, shade, size, text } from "./landing-theme";
import { centered, corners, PlainList } from "./landing-styles";
import SourceBadge, { SourceDot } from "./source-badge";
import findShadeIndex from "./source-shade";

const SOURCE_TOPS = [36, 140, 244, 348];

const WIRES = SOURCE_TOPS.map(
  (top, index) =>
    `M196 ${top + 28} C 262 ${top + 28}, 268 ${126 + index * 76}, 334 ${126 + index * 76}`,
);

const Figure = styled("figure", {
  marginTop: 0,
  marginBottom: 0,
  marginLeft: 0,
  marginRight: 0,
  [media.wide]: { maxWidth: size.heroFigureWidth },
});

const FlowDrawing = styled("svg", {
  display: "block",
  width: "100%",
  height: "auto",
  overflow: "visible",
  [media.phone]: { display: "none" },
});

const Wire = styled<"path", { $index: number }>("path", ({ $index }) => ({
  fill: "none",
  strokeWidth: 2.5,
  strokeLinecap: "round",
  opacity: 0.55,
  stroke: shade[findShadeIndex(EXAMPLE_SOURCES[$index])],
  [media.motion]: {
    strokeDasharray: 340,
    strokeDashoffset: 340,
    animationName: DRAW,
    animationDuration: motion.draw,
    animationTimingFunction: motion.easeOut,
    animationFillMode: "forwards",
    animationDelay: `${$index * 0.15}s`,
  },
}));

const SourceName = styled("text", { ...text.drawingSource, fill: color.ink });

const SmallFlow = styled("div", {
  display: "none",
  [media.phone]: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 28px minmax(0, 1fr)",
    alignItems: "center",
    gap: "8px",
  },
});

const SmallSources = withStyle(PlainList, { display: "grid", gap: "8px" });

const SmallSource = styled("li", {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  ...text.drawingRowSmall,
  backgroundColor: color.white,
  border: `${size.hairline} solid ${color.gray200}`,
  ...corners(size.smallCardRadius),
  paddingTop: "8px",
  paddingBottom: "8px",
  paddingLeft: "8px",
  paddingRight: "8px",
});

const SmallArrow = styled("span", { ...centered, color: color.secondary });

const SmallCard = styled("div", {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: "8px",
  backgroundColor: color.ink,
  color: color.white,
  ...corners("14px"),
  paddingTop: "14px",
  paddingBottom: "14px",
  paddingLeft: "12px",
  paddingRight: "12px",
});

const SmallCardTitle = styled("b", { fontSize: "15px" });

const SmallRow = styled("span", {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "8px",
  backgroundColor: color.darkSurface,
  ...corners(size.radius),
  paddingTop: "10px",
  paddingBottom: "10px",
  paddingLeft: "10px",
  paddingRight: "10px",
});

const SmallRowBar = styled("i", {
  display: "block",
  height: "8px",
  flex: 1,
  ...corners("4px"),
  backgroundColor: color.white,
  opacity: 0.85,
  [media.narrow]: { display: "none" },
});

const Caption = styled("figcaption", {
  display: "flex",
  gap: "8px",
  alignItems: "flex-start",
  ...text.small,
  color: color.secondary,
  marginTop: "14px",
  maxWidth: size.captionWidth,
});

const ShadeKey = styled("span", {
  flex: "none",
  width: size.dot,
  height: size.dot,
  ...corners("50%"),
  marginTop: "6px",
  background: `conic-gradient(${shade[0]} 0 25%, ${color.secondary} 0 50%, ${shade[2]} 0 75%, ${shade[4]} 0)`,
});

const HeroWires: FC = () => {
  const isMotionAllowed = useMotionAllowed();
  return (
    <>
      {WIRES.map((wire, index) => (
        <Wire key={wire} d={wire} $index={index} />
      ))}
      {isMotionAllowed &&
        WIRES.map((wire, index) => (
          <circle
            key={`pulse-${wire}`}
            r="5"
            fill={shade[findShadeIndex(EXAMPLE_SOURCES[index])]}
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
  <FlowDrawing viewBox="0 0 600 420" aria-hidden="true">
    <HeroWires />
    {EXAMPLE_SOURCES.map((source, index) => (
      <g key={source} transform={`translate(0 ${SOURCE_TOPS[index]})`}>
        <rect
          width="196"
          height="56"
          rx="10"
          fill={color.white}
          stroke={color.gray200}
        />
        <circle
          cx="28"
          cy="28"
          r="9"
          fill={shade[findShadeIndex(source)]}
          stroke={color.ink}
          strokeWidth="1.5"
        />
        <SourceName x="48" y="33">
          {source}
        </SourceName>
      </g>
    ))}
    <HeroRecordCard />
  </FlowDrawing>
);

const HeroFlowForSmallScreens: FC = () => (
  <SmallFlow aria-hidden="true">
    <SmallSources>
      {EXAMPLE_SOURCES.map((source) => (
        <SmallSource key={source}>
          <SourceDot source={source} /> {source}
        </SmallSource>
      ))}
    </SmallSources>
    <SmallArrow>
      <LandingIcon name="arrow" size={22} />
    </SmallArrow>
    <SmallCard>
      <SmallCardTitle>Your record</SmallCardTitle>
      {EXAMPLE_RECORDS.map((record) => (
        <SmallRow key={record.kind}>
          <SmallRowBar />
          <SourceBadge source={record.source} isInRow />
        </SmallRow>
      ))}
    </SmallCard>
  </SmallFlow>
);

const HeroDiagram: FC = () => (
  <Figure aria-labelledby="hero-figure-caption">
    <HeroFlow />
    <HeroFlowForSmallScreens />
    <Caption id="hero-figure-caption">
      <ShadeKey /> Four example sources, one record. Each record keeps the badge
      of the clinic or lab it came from.
    </Caption>
  </Figure>
);

export default HeroDiagram;
