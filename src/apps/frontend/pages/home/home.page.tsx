import { Block } from "baseui/block";
import { StyledDivider } from "baseui/divider";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RetryNotice } from "../../components";
import { useHeadingFocus, useRecordOwner } from "../../hooks";
import ConnectedRecords from "./connected-records";
import CurrentCare from "./current-care";
import HealthProfileSection from "./health-profile-section";
import HomeOverview from "./home-overview";
import useHomeOverview from "./home-overview.hook";
import HomeTitle from "./home-title";
import HomeWelcome from "./home-welcome";

const Home: FC = () => {
  const headingReference = useHeadingFocus();
  const {
    accountOwner: { givenName },
    recordOwner,
  } = useRecordOwner();
  const {
    connectedRecords,
    currentCare,
    isRecordEmpty,
    overview,
    retryNotice,
  } = useHomeOverview(headingReference);

  const greeting = givenName ? `Hello, ${givenName}` : "Hello";

  return (
    <Block data-testid="home">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="home-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HomeTitle greeting={greeting} headingReference={headingReference} />
      <RetryNotice
        {...retryNotice}
        label="Home overview error"
        retryTestIdentifier="home-overview-retry"
        testIdentifier="home-overview-error"
      />
      {isRecordEmpty ? <HomeWelcome givenName={givenName} /> : null}
      <Block as={StyledDivider} margin="0" />
      <HomeOverview {...overview} />
      <Block as={StyledDivider} margin="0" />
      <Block
        display="grid"
        gridTemplateColumns={["1fr", "1fr", "5fr 2fr"]}
        gridGap="scale800"
        paddingTop="scale1000"
      >
        <Block display="grid" gridGap="scale1000" alignContent="start">
          <CurrentCare {...currentCare} />
          <HealthProfileSection />
        </Block>
        <ConnectedRecords {...connectedRecords} />
      </Block>
    </Block>
  );
};

export default Home;
