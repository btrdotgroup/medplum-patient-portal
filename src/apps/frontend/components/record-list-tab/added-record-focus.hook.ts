import { useEffect, useRef } from "react";

import { useFocusRecovery } from "../../hooks";
import type { Nullable, RecordListTab, RecordSummary } from "../../types";
import { findRecordTitle } from "./record-title";

const findRecordAfter = <Summary extends RecordSummary>(
  records: Summary[],
  lastListedIdentifier: string,
): Summary => {
  const lastListedIndex = records.findIndex(
    ({ identifier }) => identifier === lastListedIdentifier,
  );
  return records[Math.min(lastListedIndex + 1, records.length - 1)];
};

const useAddedRecordFocus = <Summary extends RecordSummary>({
  hasMoreRecords,
  isRequesting,
  listMoreRecords,
  records,
}: RecordListTab<Summary>) => {
  const { recoverFocus, rememberPlace } = useFocusRecovery();
  const recordListReference = useRef<HTMLDivElement>(null);
  const lastRecordIdentifier = records[records.length - 1].identifier;
  const lastListedIdentifier = useRef<Nullable<string>>(
    isRequesting ? lastRecordIdentifier : null,
  );

  useEffect(() => {
    if (isRequesting) {
      return;
    }
    const identifierBeforeRequest = lastListedIdentifier.current;
    lastListedIdentifier.current = null;
    if (identifierBeforeRequest !== null && !hasMoreRecords) {
      const { identifier } = findRecordAfter(records, identifierBeforeRequest);
      recoverFocus(findRecordTitle(recordListReference.current, identifier));
    }
  }, [hasMoreRecords, isRequesting, records, recoverFocus]);

  const showMoreRecords = () => {
    rememberPlace();
    lastListedIdentifier.current = lastRecordIdentifier;
    listMoreRecords();
  };

  return { recordListReference, showMoreRecords };
};

export default useAddedRecordFocus;
