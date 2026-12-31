import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC, Ref } from "react";

import { usePageTitle, useRecordOwner } from "../../hooks";

interface CarePlansTitleProperties {
  headingReference: Ref<HTMLHeadingElement>;
}

const TITLE = "Care plans & referrals";

const CarePlansTitle: FC<CarePlansTitleProperties> = ({ headingReference }) => {
  usePageTitle(TITLE);
  const { possessivePronoun, recordOwner } = useRecordOwner();

  return (
    <>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="care-plans-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="care-plans-title"
      >
        {TITLE}
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
        data-testid="care-plans-description"
      >
        What {possessivePronoun} care teams recorded, the next steps, and the
        status of earlier care.
      </ParagraphSmall>
    </>
  );
};

export default CarePlansTitle;
