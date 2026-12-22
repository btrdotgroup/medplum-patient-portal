import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { FactValue } from "../../components";
import type { Fact } from "../../types";

interface AboutYouFactProperties {
  fact: Fact;
  label: string;
  testIdentifier: string;
}

const AboutYouFact: FC<AboutYouFactProperties> = ({
  fact: { hasFailed, isLoading, value },
  label,
  testIdentifier,
}) => (
  <>
    <ParagraphSmall as="dt" margin="0" color="contentSecondary">
      {label}
    </ParagraphSmall>
    <FactValue
      as="dd"
      hasFailed={hasFailed}
      isLoading={isLoading}
      testIdentifier={testIdentifier}
    >
      <ParagraphSmall margin="0">{value}</ParagraphSmall>
    </FactValue>
  </>
);

export default AboutYouFact;
