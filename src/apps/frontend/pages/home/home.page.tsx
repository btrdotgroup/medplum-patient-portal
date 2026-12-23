import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { StyledDivider } from "baseui/divider";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useRecordOwner } from "../../hooks";
import ConnectedRecords from "./connected-records";
import CurrentCare from "./current-care";
import HealthProfileSection from "./health-profile-section";
import HomeOverview from "./home-overview";
import useHomeOverview from "./home-overview.hook";
import HomeTitle from "./home-title";

const Home: FC = () => {
  const {
    accountOwner: { givenName },
    recordOwner,
  } = useRecordOwner();
  const {
    connectedRecords,
    currentCare,
    loadOverview,
    overview,
    overviewErrorMessage,
  } = useHomeOverview();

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
      <HomeTitle greeting={greeting} />
      {overviewErrorMessage ? (
        <Block role="alert" data-testid="home-overview-error">
          <Banner
            kind={KIND.negative}
            action={{ label: "Try again", onClick: loadOverview }}
            overrides={{
              Root: { props: { "aria-label": "Home overview error" } },
              TrailingButtonContainer: {
                props: { "data-testid": "home-overview-retry" },
              },
            }}
          >
            {overviewErrorMessage}
          </Banner>
        </Block>
      ) : null}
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
