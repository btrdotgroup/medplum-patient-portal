import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useHeadingFocus, usePageTitle, useRecordOwner } from "../../hooks";

const TITLE = "Health profile";

const HealthProfileHeader: FC = () => {
  const headingReference = useHeadingFocus();
  usePageTitle(TITLE);
  const { possessivePronoun, recordOwner } = useRecordOwner();

  return (
    <>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="health-profile-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="health-profile-title"
      >
        {TITLE}
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
        data-testid="health-profile-description"
      >
        A summary for understanding {possessivePronoun} health. Open each
        section to see individual records.
      </ParagraphSmall>
    </>
  );
};

export default HealthProfileHeader;
