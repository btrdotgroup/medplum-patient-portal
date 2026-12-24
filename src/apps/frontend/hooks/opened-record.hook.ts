import { useEffect, type Key } from "react";

import type { Nullable, RecordListTab, RecordSummary } from "../types";

interface OpenedRecordSource<Summary extends RecordSummary> {
  activeTabKey: Key;
  forgetRecord: () => void;
  openedRecordIdentifier: Nullable<string>;
  tabs: RecordListTab<Summary>[];
}

const useOpenedRecord = <Summary extends RecordSummary>({
  activeTabKey,
  forgetRecord,
  openedRecordIdentifier,
  tabs,
}: OpenedRecordSource<Summary>): Nullable<Summary> => {
  const activeTab = tabs.find(({ key }) => key === activeTabKey);
  const openedRecord =
    activeTab?.records.find(
      ({ identifier }) => identifier === openedRecordIdentifier,
    ) ?? null;
  const isListMissing =
    activeTab !== undefined && (activeTab.isLoading || activeTab.hasFailed);
  const isRecordNotListed =
    openedRecordIdentifier !== null && openedRecord === null && !isListMissing;

  useEffect(() => {
    if (isRecordNotListed) {
      forgetRecord();
    }
  }, [forgetRecord, isRecordNotListed]);

  return openedRecord;
};

export default useOpenedRecord;
