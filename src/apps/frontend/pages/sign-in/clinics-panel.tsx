import { Block } from "baseui/block";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import { useId, type FC } from "react";

import ClinicsIllustration from "./clinics-illustration";

interface ClinicsPanelProperties {
  hasDemoPatients: boolean;
}

const ClinicsPanel: FC<ClinicsPanelProperties> = ({ hasDemoPatients }) => {
  const headingIdentifier = useId();
  return (
    <Block
      as="aside"
      aria-labelledby={headingIdentifier}
      display={["none", "none", "none", "grid"]}
      gridTemplateRows="minmax(0, 1fr) auto"
      minHeight="0"
      gridGap="scale600"
      backgroundColor="backgroundInversePrimary"
      paddingTop="scale600"
      paddingBottom="scale1000"
      paddingLeft="scale900"
      paddingRight="scale900"
      data-testid="sign-in-clinics-panel"
    >
      <Block minHeight="0" overflow="hidden" display="grid">
        <ClinicsIllustration />
      </Block>
      <Block maxWidth="28rem">
        <HeadingSmall
          id={headingIdentifier}
          as="h2"
          color="contentInversePrimary"
          marginTop="0"
          marginBottom="scale300"
          data-testid="sign-in-clinics-heading"
        >
          Every clinic you have visited, in one account
        </HeadingSmall>
        <ParagraphSmall color="contentInverseSecondary" margin="0">
          Each record keeps the name of the hospital or clinic it came from.
          {hasDemoPatients
            ? " The patients and records in this demo are synthetic."
            : " The people and clinics shown are examples."}
        </ParagraphSmall>
      </Block>
    </Block>
  );
};

export default ClinicsPanel;
