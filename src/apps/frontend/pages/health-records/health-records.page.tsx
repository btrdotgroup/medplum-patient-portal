import { Block } from "baseui/block";
import type { FC } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { ALL_HEALTH_RECORDS_TAB } from "../../constants/routes";
import { useHeadingFocus, useRecordOwner } from "../../hooks";
import HealthRecordDialog from "./health-record-dialog";
import HealthRecordList from "./health-record-list";
import HealthRecordsTitle from "./health-records-title";
import useHealthRecords from "./health-records.hook";
import UnreadKindsNotice from "./unread-kinds-notice";
import useViewedRecord from "./viewed-record.hook";

const HealthRecords: FC = () => {
  const headingReference = useHeadingFocus();
  const { fullName } = useRecordOwner();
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
      <HealthRecordsTitle headingReference={headingReference} />
      <RecordListTabs
        activeTabKey={activeTabKey}
        errorLabel="Health records error"
        errorTestIdentifier="health-records-error"
        filterControls={<RecordFilterControls {...recordFilterChoices} />}
        headingReference={headingReference}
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
