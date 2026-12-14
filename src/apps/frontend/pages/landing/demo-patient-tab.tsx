import { Avatar } from "baseui/avatar";
import { Block } from "baseui/block";
import type { FC } from "react";

import type { DemoPatient } from "../../types";
import { SourceDot } from "./source-badge";

const DemoPatientTab: FC<{ patient: DemoPatient; isWideLayout: boolean }> = ({
  isWideLayout,
  patient,
}) => (
  <Block
    as="span"
    display="grid"
    gridTemplateColumns={
      isWideLayout
        ? "max-content minmax(0, 1fr) max-content"
        : "max-content max-content"
    }
    alignItems="center"
    gridColumnGap="landingSpace14"
    width={isWideLayout ? "landingPickerList" : "auto"}
  >
    <Avatar
      name={patient.name}
      size={isWideLayout ? "landingAvatarRow" : "landingAvatarTab"}
      overrides={{ Root: { props: { "aria-hidden": "true" } } }}
    />
    <Block as="span" display="grid" justifyItems="start" minWidth="0">
      <Block as="b" font="landingPatientName">
        {patient.name}
      </Block>
      {isWideLayout && (
        <>
          <Block
            as="small"
            font="landingPatientJourney"
            color="contentSecondary"
          >
            {patient.journey}
          </Block>
          <Block as="code" font="landingMonoEmail" color="contentSecondary">
            {patient.email}
          </Block>
        </>
      )}
    </Block>
    {isWideLayout && (
      <Block
        as="span"
        display="flex"
        gridGap="landingSpace4"
        aria-hidden="true"
      >
        {patient.sources.map((source) => (
          <SourceDot key={source} source={source} />
        ))}
      </Block>
    )}
  </Block>
);

export default DemoPatientTab;
