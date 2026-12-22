import { Block } from "baseui/block";
import type { FC } from "react";

import AboutYou from "./about-you";
import AtAGlance from "./at-a-glance";
import HealthHistory from "./health-history";
import HealthProfileError from "./health-profile-error";
import HealthProfileHeader from "./health-profile-header";
import useHealthProfile from "./health-profile.hook";
import SummaryMeaning from "./summary-meaning";

const HealthProfile: FC = () => {
  const {
    aboutStatus,
    activeAllergies,
    activeCarePlans,
    activePrescriptions,
    atAGlanceStatus,
    clinicalSources,
    healthProfileErrorMessage,
    recordFreshness,
    retryFailedRequests,
  } = useHealthProfile();

  return (
    <Block data-testid="health-profile">
      <HealthProfileHeader />
      {healthProfileErrorMessage ? (
        <HealthProfileError
          message={healthProfileErrorMessage}
          onRetry={retryFailedRequests}
        />
      ) : null}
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
