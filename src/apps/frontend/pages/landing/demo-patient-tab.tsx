import { styled } from "baseui";
import type { FC } from "react";

import type { DemoPatient } from "../../types";
import { readInitials } from "./landing-content";
import { centered, corners, focusRing, padding } from "./landing-styles";
import { color, media, motion, shade, size, text } from "./landing-theme";
import findShadeIndex from "./source-shade";

interface DemoPatientTabProperties {
  patient: DemoPatient;
  index: number;
  isActive: boolean;
  onChoose: () => void;
  referTab: (tab: HTMLButtonElement | null) => void;
}

const PatientTab = styled<"button", { $isActive: boolean }>(
  "button",
  ({ $isActive }) => ({
    display: "grid",
    gridTemplateColumns: `${size.avatarRow} minmax(0, 1fr) auto`,
    alignItems: "center",
    gap: "14px",
    width: "100%",
    ...padding("10px", "14px"),
    borderTop: `${size.hairline} solid`,
    borderRight: `${size.hairline} solid`,
    borderBottom: `${size.hairline} solid`,
    borderLeft: `${size.hairline} solid`,
    borderTopColor: $isActive ? color.ink : "transparent",
    borderRightColor: $isActive ? color.ink : "transparent",
    borderBottomColor: $isActive ? color.ink : "transparent",
    borderLeftColor: $isActive ? color.ink : "transparent",
    ...corners(size.cardRadius),
    backgroundColor: $isActive ? color.white : "transparent",
    boxShadow: $isActive ? `0 2px 10px ${color.softShadow}` : "none",
    textAlign: "left",
    font: "inherit",
    color: color.ink,
    cursor: "pointer",
    transition: `background ${motion.quick}, border-color ${motion.quick}`,
    ":hover": { backgroundColor: color.white },
    ...focusRing(),
    [media.wide]: {
      width: "auto",
      flex: "none",
      gridTemplateColumns: `${size.avatarTab} auto`,
      ...corners(size.pillRadius),
      backgroundColor: color.white,
      borderTopColor: $isActive ? color.ink : color.gray200,
      borderRightColor: $isActive ? color.ink : color.gray200,
      borderBottomColor: $isActive ? color.ink : color.gray200,
      borderLeftColor: $isActive ? color.ink : color.gray200,
    },
  }),
);

const Initials = styled<"span", { $isActive: boolean }>(
  "span",
  ({ $isActive }) => ({
    ...centered,
    width: size.avatarRow,
    height: size.avatarRow,
    ...corners("50%"),
    backgroundColor: $isActive ? color.ink : color.gray200,
    color: $isActive ? color.white : color.ink,
    ...text.avatarSmall,
    [media.wide]: {
      width: size.avatarTab,
      height: size.avatarTab,
      ...text.avatarSmaller,
    },
  }),
);

const PatientText = styled("span", {
  display: "grid",
  minWidth: 0,
  lineHeight: 1.35,
});

const PatientName = styled("b", {
  ...text.patientName,
  [media.wide]: { ...text.patientNameSmall, whiteSpace: "nowrap" },
});

const Journey = styled("small", {
  ...text.patientJourney,
  color: color.secondary,
  [media.wide]: { display: "none" },
});

const Email = styled("code", {
  ...text.monoEmail,
  color: color.secondary,
  overflowWrap: "anywhere",
  [media.wide]: { display: "none" },
});

const SourceDots = styled("span", {
  display: "flex",
  gap: "4px",
  [media.wide]: { display: "none" },
});

const SourceDot = styled<"i", { $shadeIndex: number }>(
  "i",
  ({ $shadeIndex }) => ({
    width: size.dot,
    height: size.dot,
    ...corners("50%"),
    boxShadow: `inset 0 0 0 1.5px ${color.ink}`,
    backgroundColor: shade[$shadeIndex],
  }),
);

const DemoPatientTab: FC<DemoPatientTabProperties> = ({
  index,
  isActive,
  onChoose,
  patient,
  referTab,
}) => (
  <PatientTab
    ref={referTab}
    type="button"
    role="tab"
    id={`demo-patient-tab-${index}`}
    aria-selected={isActive}
    aria-controls="demo-patient-tab-panel"
    tabIndex={isActive ? 0 : -1}
    $isActive={isActive}
    onClick={onChoose}
  >
    <Initials $isActive={isActive} aria-hidden="true">
      {readInitials(patient.name)}
    </Initials>
    <PatientText>
      <PatientName>{patient.name}</PatientName>
      <Journey>{patient.journey}</Journey>
      <Email>{patient.email}</Email>
    </PatientText>
    <SourceDots aria-hidden="true">
      {patient.sources.map((source) => (
        <SourceDot key={source} $shadeIndex={findShadeIndex(source)} />
      ))}
    </SourceDots>
  </PatientTab>
);

export default DemoPatientTab;
