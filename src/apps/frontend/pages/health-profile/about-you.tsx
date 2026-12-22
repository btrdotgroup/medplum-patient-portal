import { Block } from "baseui/block";
import { HeadingSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordDetail } from "../../components";
import { useRecordDetailColumns, useRecordOwner } from "../../hooks";
import type { Fact } from "../../types";
import AboutYouFact from "./about-you-fact";
import { ABOUT_ROW_TITLE } from "./health-profile-text";
import OtherNames from "./other-names";

interface AboutYouProperties {
  clinicalSources: Fact;
  recordFreshness: Fact;
  status: string;
}

const AboutYou: FC<AboutYouProperties> = ({
  clinicalSources,
  recordFreshness,
  status,
}) => {
  const { aboutHeading, fullName, recordAccess } = useRecordOwner();
  const recordDetailColumns = useRecordDetailColumns();

  return (
    <Block as="section">
      <HeadingSmall as="h2" margin="0" data-testid="about-you-heading">
        {aboutHeading}
      </HeadingSmall>
      <Block
        role="status"
        className="visually-hidden"
        data-testid="about-you-status"
      >
        {status}
      </Block>
      <Block
        as="dl"
        display="grid"
        gridTemplateColumns={recordDetailColumns}
        gridGap="scale600"
        marginTop="scale800"
        marginBottom="0"
        data-testid="about-you"
      >
        <RecordDetail label="Patient" value={fullName} />
        <RecordDetail label="Record access" value={recordAccess} />
        <AboutYouFact
          fact={clinicalSources}
          label={ABOUT_ROW_TITLE.CLINICAL_SOURCES}
          testIdentifier="health-profile-clinical-sources"
        />
        <AboutYouFact
          fact={recordFreshness}
          label={ABOUT_ROW_TITLE.RECORD_FRESHNESS}
          testIdentifier="health-profile-record-freshness"
        />
      </Block>
      <OtherNames />
    </Block>
  );
};

export default AboutYou;
