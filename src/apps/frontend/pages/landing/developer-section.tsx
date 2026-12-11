import { styled, withStyle } from "baseui";
import { Button } from "baseui/button";
import type { FC } from "react";

import LandingIcon from "./landing-icon";
import { DEVELOPER_LINKS, DEVELOPER_STEPS } from "./landing-content";
import { TRAVEL } from "./landing-motion";
import {
  centered,
  corners,
  Eyebrow,
  buttonStates,
  padding,
  PageWidth,
  PlainList,
  Section,
  SectionHeading,
} from "./landing-styles";
import { color, media, motion, size, text } from "./landing-theme";
import Reveal from "./reveal";

const DarkSection = withStyle(Section, {
  backgroundColor: color.ink,
  color: color.white,
});

const DeveloperHead = styled("div", {
  display: "grid",
  justifyItems: "center",
  textAlign: "center",
  marginBottom: "48px",
});

const License = styled("span", {
  marginTop: "18px",
  ...text.license,
  border: `${size.hairline} solid ${color.darkLine}`,
  ...corners(size.pillRadius),
  ...padding("5px", "14px"),
  color: color.white,
});

const Steps = styled("ol", {
  listStyleType: "none",
  marginTop: 0,
  marginBottom: 0,
  paddingLeft: 0,
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 0,
  position: "relative",
  [media.tablet]: {
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "24px",
    maxWidth: size.stepsWidthTablet,
    marginLeft: "auto",
    marginRight: "auto",
  },
});

const Step = styled("li", {
  position: "relative",
  display: "grid",
  gap: "10px",
  alignContent: "start",
  justifyItems: "center",
  textAlign: "center",
  ...padding("0", "16px"),
  ":not(:last-child)::after": {
    content: '""',
    position: "absolute",
    left: size.stepWireStart,
    right: size.stepWireEnd,
    top: "18px",
    height: size.rule,
    background: `repeating-linear-gradient(90deg, ${color.white} 0 6px, transparent 6px 12px)`,
    opacity: 0.5,
  },
  [media.tablet]: {
    gridTemplateColumns: `${size.stepNumber} minmax(0, 1fr)`,
    justifyItems: "start",
    textAlign: "left",
    ...padding("0", "0"),
    ":not(:last-child)::after": { display: "none" },
  },
});

const StepNumber = styled("span", {
  ...centered,
  width: size.stepNumber,
  height: size.stepNumber,
  ...corners("50%"),
  backgroundColor: color.white,
  color: color.ink,
  ...text.stepNumber,
  position: "relative",
  zIndex: 1,
});

const StepCommand = styled("code", {
  justifySelf: "center",
  ...text.monoStep,
  backgroundColor: color.darkSurface,
  border: `${size.hairline} solid ${color.darkBorder}`,
  ...corners(size.tabIconRadius),
  ...padding("8px", "12px"),
  overflowWrap: "anywhere",
  maxWidth: "100%",
  [media.tablet]: { gridColumn: 2, gridRow: 1, justifySelf: "start" },
});

const StepPurpose = styled("span", {
  color: color.darkMuted,
  fontSize: "15px",
  [media.tablet]: { gridColumn: 2 },
});

const Architecture = styled("div", {
  display: "grid",
  gridTemplateColumns: `minmax(0, 1fr) ${size.architectureWire} minmax(0, 1fr)`,
  alignItems: "center",
  gap: 0,
  marginTop: "56px",
  maxWidth: size.architectureWidth,
  marginLeft: "auto",
  marginRight: "auto",
  [media.phone]: { gridTemplateColumns: "minmax(0, 1fr)" },
});

const ArchitectureNode = styled("div", {
  display: "grid",
  justifyItems: "center",
  gap: "4px",
  backgroundColor: color.darkSurface,
  border: `${size.hairline} solid ${color.darkBorder}`,
  ...corners(size.architectureRadius),
  ...padding("24px", "24px"),
  textAlign: "center",
});

const ArchitectureTitle = styled("b", text.architectureTitle);

const ArchitectureNote = styled("small", {
  color: color.darkMuted,
  fontSize: "13px",
});

const ArchitectureWire = styled("div", {
  position: "relative",
  height: "40px",
  "::before": {
    content: '""',
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    height: size.rule,
    backgroundColor: color.darkLine,
  },
  [media.phone]: {
    height: "48px",
    width: size.rule,
    justifySelf: "center",
    "::before": {
      left: 0,
      right: "auto",
      top: 0,
      bottom: 0,
      width: size.rule,
      height: "auto",
    },
  },
});

const WIRE_DOT_PLACES = ["0", size.wirePercent, size.wireEnd];

const WireDot = styled<"i", { $index: number }>("i", ({ $index }) => ({
  position: "absolute",
  top: "50%",
  width: size.wireDot,
  height: size.wireDot,
  marginTop: size.wireDotOffset,
  ...corners("50%"),
  backgroundColor: color.white,
  left: WIRE_DOT_PLACES[$index],
  [media.motion]: {
    animationName: TRAVEL,
    animationDuration: motion.travel,
    animationTimingFunction: "linear",
    animationIterationCount: "infinite",
    animationDelay: `${$index * 0.8}s`,
  },
  [media.phone]: { display: "none" },
}));

const ExampleDataNote = styled("p", {
  gridColumn: "1 / -1",
  marginTop: "18px",
  marginBottom: 0,
  color: color.darkMuted,
  fontSize: "15px",
  textAlign: "center",
});

const InlineCommand = styled("code", {
  ...text.monoInline,
  color: color.white,
  backgroundColor: color.darkSurface,
  ...corners("4px"),
  ...padding("2px", "6px"),
});

const DeveloperLinks = withStyle(PlainList, {
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "center",
  gap: "10px",
  marginTop: "48px",
});

const DEVELOPER_LINK_OVERRIDES = {
  BaseButton: {
    style: {
      gap: "8px",
      minHeight: "44px",
      ...padding("0", "16px"),
      ...corners(size.radius),
      border: `${size.hairline} solid ${color.darkLine}`,
      color: color.white,
      textDecoration: "none",
      ...text.developerLink,
      ...buttonStates({
        fill: "transparent",
        hover: color.darkSurface,
        ringColor: color.white,
      }),
    },
  },
};

const DeveloperArchitecture: FC = () => (
  <Architecture>
    <ArchitectureNode>
      <LandingIcon name="spark" size={20} />
      <ArchitectureTitle>Your portal</ArchitectureTitle>
      <ArchitectureNote>this code</ArchitectureNote>
    </ArchitectureNode>
    <ArchitectureWire aria-hidden="true">
      {WIRE_DOT_PLACES.map((place, index) => (
        <WireDot key={place} $index={index} />
      ))}
    </ArchitectureWire>
    <ArchitectureNode>
      <LandingIcon name="folder" size={20} />
      <ArchitectureTitle>Your Medplum project</ArchitectureTitle>
      <ArchitectureNote>accounts and records</ArchitectureNote>
    </ArchitectureNode>
    <ExampleDataNote>
      <InlineCommand>npm run load:example</InlineCommand> adds the seven example
      patients.
    </ExampleDataNote>
  </Architecture>
);

const DeveloperSection: FC = () => (
  <DarkSection id="developers" aria-labelledby="developers-heading">
    <PageWidth>
      <Reveal>
        <DeveloperHead>
          <Eyebrow $isInverse>For developers</Eyebrow>
          <SectionHeading id="developers-heading" $isInverse>
            Open source, built on Medplum
          </SectionHeading>
          <License>Apache License 2.0</License>
        </DeveloperHead>
      </Reveal>
      <Reveal>
        <Steps>
          {DEVELOPER_STEPS.map((step, index) => (
            <Step key={step.command}>
              <StepNumber>{index + 1}</StepNumber>
              <StepCommand>{step.command}</StepCommand>
              <StepPurpose>{step.purpose}</StepPurpose>
            </Step>
          ))}
        </Steps>
      </Reveal>
      <Reveal>
        <DeveloperArchitecture />
      </Reveal>
      <Reveal>
        <DeveloperLinks>
          {DEVELOPER_LINKS.map((link) => (
            <li key={link.title}>
              <Button href={link.address} overrides={DEVELOPER_LINK_OVERRIDES}>
                {link.title} <LandingIcon name="arrowUpRight" size={18} />
              </Button>
            </li>
          ))}
        </DeveloperLinks>
      </Reveal>
    </PageWidth>
  </DarkSection>
);

export default DeveloperSection;
