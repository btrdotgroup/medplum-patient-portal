import { Block } from "baseui/block";
import { HeadingSmall, ParagraphMedium } from "baseui/typography";
import type { FC } from "react";

const SummaryMeaning: FC = () => (
  <Block as="section" marginTop="scale900" data-testid="summary-meaning">
    <HeadingSmall as="h2" margin="0" data-testid="summary-meaning-heading">
      What this summary means
    </HeadingSmall>
    <ParagraphMedium
      marginTop="scale600"
      marginBottom="0"
      data-testid="summary-meaning-text"
    >
      Recorded clinical status, patient-reported changes, and unavailable
      information are different.
    </ParagraphMedium>
  </Block>
);

export default SummaryMeaning;
