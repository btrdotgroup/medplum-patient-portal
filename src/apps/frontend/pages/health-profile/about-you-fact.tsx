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
  fact: { value, ...factState },
  label,
  testIdentifier,
}) => (
  <>
    <ParagraphSmall as="dt" margin="0" color="contentSecondary">
      {label}
    </ParagraphSmall>
    <FactValue {...factState} as="dd" testIdentifier={testIdentifier}>
      <ParagraphSmall margin="0">{value}</ParagraphSmall>
    </FactValue>
  </>
);

export default AboutYouFact;
