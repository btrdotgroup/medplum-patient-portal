import { useCallback, useEffect } from "react";

import {
  RecordSourceNames,
  type AsynchronousOperationError,
  type ListedRecordSourceNames,
  type ListRecordSourcesParameters,
  type Nullable,
  type RetryableRequest,
} from "../types";

interface RecordSourceNamesSource {
  listRecordSourceNames: (
    parameters: ListRecordSourcesParameters,
  ) => Promise<unknown>;
  patientReference: string;
  recordSourceNames: Nullable<ListedRecordSourceNames>;
  recordSourceNamesError: Nullable<AsynchronousOperationError>;
}

const NO_RECORD_SOURCE_NAMES = new RecordSourceNames();

const useRecordSourceNames = ({
  listRecordSourceNames,
  patientReference,
  recordSourceNames,
  recordSourceNamesError,
}: RecordSourceNamesSource) => {
  const listNames = useCallback(
    () => listRecordSourceNames({ patientReference }),
    [listRecordSourceNames, patientReference],
  );

  useEffect(() => {
    void Promise.allSettled([listNames()]);
  }, [listNames]);

  const recordSourceRequest: RetryableRequest = {
    error: recordSourceNamesError,
    retry: listNames,
  };

  return {
    recordSourceNames: recordSourceNames ?? NO_RECORD_SOURCE_NAMES,
    recordSourceRequest,
    recordSources: recordSourceNames?.sources ?? null,
  };
};

export default useRecordSourceNames;
