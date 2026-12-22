import { useRecordSourceContext } from "../contexts";

const useRecordSourceAnswers = () => {
  const {
    hasLastReceivedAnswer,
    hasRecordSourceNamesAnswer,
    isLastReceivedLoading,
    isLastReceivedRequesting,
    isRecordSourceNamesLoading,
    isRecordSourceNamesRequesting,
    lastReceived,
    lastReceivedError,
    recordSourceNames,
    recordSourceNamesError,
  } = useRecordSourceContext();

  return {
    lastReceivedAnswer: {
      hasFailed: lastReceivedError !== null && !hasLastReceivedAnswer,
      isLoading: isLastReceivedLoading,
      isRequesting: isLastReceivedRequesting,
      lastReceived,
    },
    sourceCountAnswer: {
      hasFailed: recordSourceNamesError !== null && !hasRecordSourceNamesAnswer,
      isLoading: isRecordSourceNamesLoading,
      isRequesting: isRecordSourceNamesRequesting,
      sourceCount: recordSourceNames?.sourceCount ?? null,
    },
  };
};

export default useRecordSourceAnswers;
