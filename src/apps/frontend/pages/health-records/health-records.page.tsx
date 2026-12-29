import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { ALL_HEALTH_RECORDS_TAB } from "../../constants/routes";
import { useHeadingFocus, usePageTitle, useRecordOwner } from "../../hooks";
import HealthRecordDialog from "./health-record-dialog";
import HealthRecordList from "./health-record-list";
import useHealthRecords from "./health-records.hook";
import UnreadKindsNotice from "./unread-kinds-notice";
import useViewedRecord from "./viewed-record.hook";

const TITLE = "Health records";

const HealthRecords: FC = () => {
  const headingReference = useHeadingFocus();
  usePageTitle(TITLE);
  const { fullName, possessivePronoun, recordOwner } = useRecordOwner();
  const {
    activeTabKey,
    openTab,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
    unreadKindTitles,
  } = useHealthRecords();
  const { closeRecord, isRecordOpen, viewedRecord, viewRecord } =
    useViewedRecord(
      tabs.find(({ key }) => key === activeTabKey)?.records ?? [],
    );

  return (
    <Block data-testid="health-records">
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
      <RecordListTabs
        activeTabKey={activeTabKey}
        errorLabel="Health records error"
        errorTestIdentifier="health-records-error"
        filterControls={<RecordFilterControls {...recordFilterChoices} />}
        onTabChange={openTab}
        otherRequests={[recordSourceRequest]}
        tabs={tabs}
      >
        {(tab) => (
          <>
            {tab.key === ALL_HEALTH_RECORDS_TAB.key ? (
              <UnreadKindsNotice titles={unreadKindTitles} />
            ) : null}
            <HealthRecordList tab={tab} onViewRecord={viewRecord} />
          </>
        )}
      </RecordListTabs>
      <HealthRecordDialog
        isOpen={isRecordOpen}
        record={viewedRecord}
        patientName={fullName}
        onClose={closeRecord}
      />
    </Block>
  );
};

export default HealthRecords;
