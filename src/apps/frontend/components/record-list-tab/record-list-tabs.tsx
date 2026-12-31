import { Tab, Tabs } from "baseui/tabs-motion";
import type { Key, ReactNode, RefObject } from "react";

import { useRetryNotice } from "../../hooks";
import type {
  RecordListTab,
  RecordSummary,
  RetryableRequest,
} from "../../types";
import RetryNotice from "../retry-notice/retry-notice";

interface RecordListTabsProperties<Summary extends RecordSummary> {
  activeTabKey: Key;
  children: (tab: RecordListTab<Summary>) => ReactNode;
  errorLabel: string;
  errorTestIdentifier: string;
  filterControls: ReactNode;
  headingReference: RefObject<HTMLHeadingElement>;
  onTabChange: (tabKey: Key) => void;
  otherRequests: RetryableRequest[];
  tabs: RecordListTab<Summary>[];
}

const RecordListTabs = <Summary extends RecordSummary>({
  activeTabKey,
  children,
  errorLabel,
  errorTestIdentifier,
  filterControls,
  headingReference,
  onTabChange,
  otherRequests,
  tabs,
}: RecordListTabsProperties<Summary>) => {
  const retryNotice = useRetryNotice({
    focusTargetReference: headingReference,
    requests: [...tabs, ...otherRequests],
  });

  return (
    <>
      <RetryNotice
        {...retryNotice}
        label={errorLabel}
        retryTestIdentifier={`${errorTestIdentifier}-retry`}
        testIdentifier={errorTestIdentifier}
      />
      <Tabs
        activeKey={activeTabKey}
        onChange={({ activeKey }) => onTabChange(activeKey)}
        activateOnFocus
      >
        {tabs.map((tab) => (
          <Tab
            key={tab.key}
            title={tab.title}
            overrides={{
              Tab: { props: { "data-testid": `${tab.key}-tab` } },
              TabPanel: { props: { "data-testid": `${tab.key}-panel` } },
            }}
          >
            {filterControls}
            {children(tab)}
          </Tab>
        ))}
      </Tabs>
    </>
  );
};

export default RecordListTabs;
