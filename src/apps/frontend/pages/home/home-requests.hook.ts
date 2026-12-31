import { useCallback, useEffect, useMemo } from "react";

import {
  useAppointmentContext,
  useCarePlanContext,
  useRecordSourceContext,
} from "../../contexts";
import { useRecordOwner } from "../../hooks";
import type { RetryableRequest } from "../../types";

const useReceivedRecordsLoad = () => {
  const { isAccountRecord, patientReference } = useRecordOwner();
  const { checkForRecords, findLastReceived } = useRecordSourceContext();

  return useCallback(async () => {
    const lastReceived = await findLastReceived({ patientReference });
    if (isAccountRecord && lastReceived === null) {
      await checkForRecords({ patientReference });
    }
  }, [checkForRecords, findLastReceived, isAccountRecord, patientReference]);
};

const useHomeLoads = () => {
  const { patientReference } = useRecordOwner();
  const { countActiveCarePlans, listCarePlanPreview } = useCarePlanContext();
  const { getNextAppointment } = useAppointmentContext();
  const { listRecordSourceNames } = useRecordSourceContext();
  const loadReceivedRecords = useReceivedRecordsLoad();

  return useMemo(
    () => ({
      countCarePlans: () => countActiveCarePlans(patientReference),
      findNextVisit: () => getNextAppointment(patientReference),
      listSourceNames: () => listRecordSourceNames({ patientReference }),
      loadReceivedRecords,
      previewCarePlans: () => listCarePlanPreview({ patientReference }),
    }),
    [
      countActiveCarePlans,
      getNextAppointment,
      listCarePlanPreview,
      listRecordSourceNames,
      loadReceivedRecords,
      patientReference,
    ],
  );
};

const useHomeRequests = (): RetryableRequest[] => {
  const { activeCarePlanCountError, carePlanPreviewError } =
    useCarePlanContext();
  const { nextAppointmentError } = useAppointmentContext();
  const {
    lastReceived,
    lastReceivedError,
    recordCheckError,
    recordSourceNamesError,
  } = useRecordSourceContext();
  const loads = useHomeLoads();

  useEffect(() => {
    void Promise.allSettled(Object.values(loads).map((load) => load()));
  }, [loads]);

  return [
    { error: activeCarePlanCountError, retry: loads.countCarePlans },
    { error: recordSourceNamesError, retry: loads.listSourceNames },
    { error: nextAppointmentError, retry: loads.findNextVisit },
    { error: carePlanPreviewError, retry: loads.previewCarePlans },
    {
      error:
        lastReceivedError ?? (lastReceived === null ? recordCheckError : null),
      retry: loads.loadReceivedRecords,
    },
  ];
};

export default useHomeRequests;
