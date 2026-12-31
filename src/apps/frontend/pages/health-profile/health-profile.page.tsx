import { Block } from "baseui/block";
import type { FC } from "react";

import { RetryNotice } from "../../components";
import { useHeadingFocus } from "../../hooks";
import AboutYou from "./about-you";
import AtAGlance from "./at-a-glance";
import HealthHistory from "./health-history";
import HealthProfileHeader from "./health-profile-header";
import useHealthProfile from "./health-profile.hook";
import SummaryMeaning from "./summary-meaning";

const HealthProfile: FC = () => {
  const headingReference = useHeadingFocus();
  const {
    aboutStatus,
    activeAllergies,
    activeCarePlans,
    activePrescriptions,
    atAGlanceStatus,
    clinicalSources,
    recordFreshness,
    retryNotice,
  } = useHealthProfile(headingReference);

  return (
    <Block data-testid="health-profile">
      <HealthProfileHeader headingReference={headingReference} />
      <RetryNotice
        {...retryNotice}
        label="Health profile error"
        retryTestIdentifier="health-profile-retry"
        testIdentifier="health-profile-error"
      />
      <Block
        display="grid"
        gridTemplateColumns={["1fr", "1fr", "1fr", "1fr 1.1fr"]}
        gridGap="scale900"
      >
        <AboutYou
          clinicalSources={clinicalSources}
          recordFreshness={recordFreshness}
          status={aboutStatus}
        />
        <AtAGlance
          activeAllergies={activeAllergies}
          activeCarePlans={activeCarePlans}
          activePrescriptions={activePrescriptions}
          status={atAGlanceStatus}
        />
      </Block>
      <HealthHistory />
      <SummaryMeaning />
    </Block>
  );
};

export default HealthProfile;
