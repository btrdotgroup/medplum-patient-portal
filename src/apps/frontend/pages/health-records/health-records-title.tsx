import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC, Ref } from "react";

import { usePageTitle, useRecordOwner } from "../../hooks";

interface HealthRecordsTitleProperties {
  headingReference: Ref<HTMLHeadingElement>;
}

const TITLE = "Health records";

const HealthRecordsTitle: FC<HealthRecordsTitleProperties> = ({
  headingReference,
}) => {
  usePageTitle(TITLE);
  const { possessivePronoun, recordOwner } = useRecordOwner();

  return (
    <>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="health-records-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="health-records-title"
      >
        {TITLE}
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
        data-testid="health-records-description"
      >
        Browse {possessivePronoun} available history by type.
      </ParagraphSmall>
    </>
  );
};

export default HealthRecordsTitle;
