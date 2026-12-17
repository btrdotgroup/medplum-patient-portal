import { Block } from "baseui/block";
import { HeadingSmall } from "baseui/typography";
import type { FC } from "react";

import routes, { HEALTH_RECORDS_TAB } from "../../constants/routes";
import type { Fact } from "../../types";
import { buildHealthRecordsTabPath } from "../../utilities";
import GlanceRow from "./glance-row";
import { AT_A_GLANCE_TITLE, GLANCE_ROW_TITLE } from "./health-profile-text";

interface AtAGlanceProperties {
  activeAllergies: Fact;
  activeCarePlans: Fact;
  activePrescriptions: Fact;
  status: string;
}

const AtAGlance: FC<AtAGlanceProperties> = ({
  activeAllergies,
  activeCarePlans,
  activePrescriptions,
  status,
}) => (
  <Block as="section">
    <HeadingSmall as="h2" margin="0">
      {AT_A_GLANCE_TITLE}
    </HeadingSmall>
    <Block
      role="status"
      className="visually-hidden"
      data-testid="at-a-glance-status"
    >
      {status}
    </Block>
    <Block
      as="ul"
      marginTop="scale600"
      marginBottom="0"
      padding="0"
      data-testid="at-a-glance"
    >
      <GlanceRow
        title={GLANCE_ROW_TITLE.CURRENT_TREATMENT}
        fact={activeCarePlans}
        link={null}
        testIdentifier="health-profile-active-care-plans"
      />
      <GlanceRow
        title={GLANCE_ROW_TITLE.MEDICATIONS}
        fact={activePrescriptions}
        link={{ label: "View medications", path: routes.MEDICATIONS }}
        testIdentifier="health-profile-active-prescriptions"
      />
      <GlanceRow
        title={GLANCE_ROW_TITLE.ALLERGIES}
        fact={activeAllergies}
        link={{
          label: "View allergies",
          path: buildHealthRecordsTabPath(HEALTH_RECORDS_TAB.ALLERGIES.key),
        }}
        testIdentifier="health-profile-active-allergies"
      />
    </Block>
  </Block>
);

export default AtAGlance;
