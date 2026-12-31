import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { useHeadingFocus, usePageTitle, useRecordOwner } from "../../hooks";
import MedicationList from "./medication-list";
import useMedications from "./medications.hook";

const TITLE = "Medications";

const Medications: FC = () => {
  const headingReference = useHeadingFocus();
  usePageTitle(TITLE);
  const { recordOwner } = useRecordOwner();
  const {
    activeTabKey,
    openTab,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  } = useMedications();

  return (
    <Block data-testid="medications">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="medications-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        marginTop="0"
        marginBottom="scale900"
        data-testid="medications-title"
      >
        {TITLE}
      </HeadingMedium>
      <RecordListTabs
        activeTabKey={activeTabKey}
        errorLabel="Medications error"
        errorTestIdentifier="medications-error"
        filterControls={<RecordFilterControls {...recordFilterChoices} />}
        headingReference={headingReference}
        onTabChange={openTab}
        otherRequests={[recordSourceRequest]}
        tabs={tabs}
      >
        {(tab) => <MedicationList tab={tab} />}
      </RecordListTabs>
    </Block>
  );
};

export default Medications;
