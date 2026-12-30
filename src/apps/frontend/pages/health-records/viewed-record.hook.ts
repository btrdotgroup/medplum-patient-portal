import { deepEquals } from "@medplum/core";
import { useState } from "react";

import { useHealthRecordAccessContext } from "../../contexts";
import type { Nullable } from "../../types";
import type { HealthRecordSummary } from "./health-record-summary";

const useViewedRecord = (listedRecords: HealthRecordSummary[]) => {
  const { areDevicesAllowed, isFamilyHistoryAllowed } =
    useHealthRecordAccessContext();
  const [openedRecord, setOpenedRecord] =
    useState<Nullable<HealthRecordSummary>>(null);
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const isAboutDevice = openedRecord !== null && openedRecord.device !== null;
  const isAboutRelative =
    openedRecord !== null && openedRecord.relative !== null;

  if (
    (isAboutDevice && !areDevicesAllowed) ||
    (isAboutRelative && !isFamilyHistoryAllowed)
  ) {
    setOpenedRecord(null);
    setIsRecordOpen(false);
  }

  const listedRecord = listedRecords.find(
    ({ identifier }) => identifier === openedRecord?.identifier,
  );

  if (listedRecord && !deepEquals(listedRecord, openedRecord)) {
    setOpenedRecord(listedRecord);
  }

  return {
    closeRecord: () => setIsRecordOpen(false),
    isRecordOpen,
    viewRecord: (record: HealthRecordSummary) => {
      setOpenedRecord(record);
      setIsRecordOpen(true);
    },
    viewedRecord: listedRecord ?? openedRecord,
  };
};

export default useViewedRecord;
