import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { useHeadingFocus, usePageTitle, useRecordOwner } from "../../hooks";
import TestReportList from "./test-report-list";
import useTestResults from "./test-results.hook";

const TITLE = "Test results";

const TestResults: FC = () => {
  const headingReference = useHeadingFocus();
  usePageTitle(TITLE);
  const { recordOwner } = useRecordOwner();
  const {
    activeTabKey,
    openTab,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  } = useTestResults();

  return (
    <Block data-testid="test-results">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="test-results-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="test-results-title"
      >
        {TITLE}
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
      >
        Lab reports, imaging, and other results.
      </ParagraphSmall>
      <RecordListTabs
        activeTabKey={activeTabKey}
        errorLabel="Test results error"
        errorTestIdentifier="test-results-error"
        filterControls={<RecordFilterControls {...recordFilterChoices} />}
        headingReference={headingReference}
        onTabChange={openTab}
        otherRequests={[recordSourceRequest]}
        tabs={tabs}
      >
        {(tab) => <TestReportList tab={tab} />}
      </RecordListTabs>
    </Block>
  );
};

export default TestResults;
