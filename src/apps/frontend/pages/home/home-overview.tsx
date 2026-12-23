import { Block } from "baseui/block";
import type { FC } from "react";

import type { Fact, Nullable } from "../../types";
import { OVERVIEW_FACT_LABEL } from "./home-overview-text";
import OverviewFact from "./overview-fact";

interface HomeOverviewProperties {
  activeCarePlans: Fact;
  availableSources: Fact;
  nextVisit: Fact;
  nextVisitPath: Nullable<string>;
  status: string;
}

const HomeOverview: FC<HomeOverviewProperties> = ({
  activeCarePlans,
  availableSources,
  nextVisit,
  nextVisitPath,
  status,
}) => (
  <>
    <Block
      role="status"
      className="visually-hidden"
      data-testid="home-overview-status"
    >
      {status}
    </Block>
    <Block
      as="dl"
      display="grid"
      gridTemplateColumns={["1fr", "1fr", "repeat(3, 1fr)"]}
      gridGap="scale800"
      margin="0"
      paddingTop="scale800"
      paddingBottom="scale800"
      data-testid="home-overview"
    >
      <OverviewFact
        {...activeCarePlans}
        label={OVERVIEW_FACT_LABEL.ACTIVE_CARE_PLANS}
        testIdentifier="active-care-plans"
      />
      <OverviewFact
        {...availableSources}
        label={OVERVIEW_FACT_LABEL.AVAILABLE_SOURCES}
        testIdentifier="available-sources"
      />
      <OverviewFact
        {...nextVisit}
        label={OVERVIEW_FACT_LABEL.NEXT_VISIT}
        link={
          nextVisitPath
            ? { label: "View next visit", path: nextVisitPath }
            : null
        }
        testIdentifier="next-visit"
      />
    </Block>
  </>
);

export default HomeOverview;
