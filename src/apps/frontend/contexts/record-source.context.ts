import { createContext, useContext, useMemo } from "react";

import useReader from "../hooks/reader.hook";
import type {
  AsynchronousResultState,
  CheckForRecordsParameters,
  FindLastReceivedParameters,
  ListedRecordSourceNames,
  ListRecordSourcesParameters,
  Nullable,
} from "../types";

type RecordSourceContextType = {
  checkForRecords: (
    parameters: CheckForRecordsParameters,
  ) => Promise<Nullable<boolean>>;
  findLastReceived: (
    parameters: FindLastReceivedParameters,
  ) => Promise<Nullable<string>>;
  lastReceivedState: AsynchronousResultState<string>;
  listRecordSourceNames: (
    parameters: ListRecordSourcesParameters,
  ) => Promise<Nullable<ListedRecordSourceNames>>;
  recordCheckState: AsynchronousResultState<boolean>;
  recordSourceNamesState: AsynchronousResultState<ListedRecordSourceNames>;
};

export const RecordSourceContext =
  createContext<Nullable<RecordSourceContextType>>(null);

export const useRecordSourceContext = () => {
  const recordSourceContext = useContext(RecordSourceContext);
  if (!recordSourceContext) {
    throw new Error(
      "useRecordSourceContext must be used inside RecordSourceProvider",
    );
  }
  const {
    checkForRecords,
    findLastReceived,
    lastReceivedState,
    listRecordSourceNames,
    recordCheckState,
    recordSourceNamesState,
  } = recordSourceContext;
  const { error, hasAnswer, isLoading, isRequesting, result } = useReader(
    recordSourceNamesState,
  );
  const lastReceivedReader = useReader(lastReceivedState);
  const recordCheckReader = useReader(recordCheckState);
  return useMemo(
    () => ({
      checkForRecords,
      findLastReceived,
      hasLastReceivedAnswer: lastReceivedReader.hasAnswer,
      hasRecords: recordCheckReader.result,
      hasRecordSourceNamesAnswer: hasAnswer,
      isLastReceivedLoading: lastReceivedReader.isLoading,
      isLastReceivedRequesting: lastReceivedReader.isRequesting,
      isRecordSourceNamesLoading: isLoading,
      isRecordSourceNamesRequesting: isRequesting,
      lastReceived: lastReceivedReader.result,
      lastReceivedError: lastReceivedReader.error,
      listRecordSourceNames,
      recordCheckError: recordCheckReader.error,
      recordSourceNames: result,
      recordSourceNamesError: error,
    }),
    [
      checkForRecords,
      error,
      findLastReceived,
      hasAnswer,
      isLoading,
      isRequesting,
      lastReceivedReader.error,
      lastReceivedReader.hasAnswer,
      lastReceivedReader.isLoading,
      lastReceivedReader.isRequesting,
      lastReceivedReader.result,
      listRecordSourceNames,
      recordCheckReader.error,
      recordCheckReader.result,
      result,
    ],
  );
};
