import { useCallback, useEffect, useState } from "react";

import {
  useAppointmentContext,
  useCarePlanContext,
  useRecordSourceContext,
} from "../../contexts";
import { useRecordOwner } from "../../hooks";

const useReceivedRecordsRequest = () => {
  const { isAccountRecord, patientReference } = useRecordOwner();
  const { checkForRecords, findLastReceived } = useRecordSourceContext();

  return useCallback(async () => {
    const lastReceived = await findLastReceived({ patientReference });
    if (isAccountRecord && lastReceived === null) {
      await checkForRecords({ patientReference });
    }
  }, [checkForRecords, findLastReceived, isAccountRecord, patientReference]);
};

const useHomeRequests = () => {
  const { patientReference } = useRecordOwner();
  const { countActiveCarePlans, listCarePlanPreview } = useCarePlanContext();
  const { getNextAppointment } = useAppointmentContext();
  const { listRecordSourceNames } = useRecordSourceContext();
  const loadReceivedRecords = useReceivedRecordsRequest();
  const [pendingRetryCount, setPendingRetryCount] = useState(0);

  const loadOverview = useCallback(async () => {
    await Promise.allSettled([
      countActiveCarePlans(patientReference),
      getNextAppointment(patientReference),
      listRecordSourceNames({ patientReference }),
      listCarePlanPreview({ patientReference }),
      loadReceivedRecords(),
    ]);
  }, [
    countActiveCarePlans,
    getNextAppointment,
    listCarePlanPreview,
    listRecordSourceNames,
    loadReceivedRecords,
    patientReference,
  ]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const retryOverview = async () => {
    setPendingRetryCount((count) => count + 1);
    await loadOverview();
    setPendingRetryCount((count) => count - 1);
  };

  return { isRetrying: pendingRetryCount > 0, retryOverview };
};

export default useHomeRequests;
