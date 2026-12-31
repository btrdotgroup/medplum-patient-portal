import { useRecordSourceContext } from "../contexts";
import { describeReadFailure } from "../utilities";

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
      ...describeReadFailure({
        error: lastReceivedError,
        hasAnswer: hasLastReceivedAnswer,
      }),
      isLoading: isLastReceivedLoading,
      isRequesting: isLastReceivedRequesting,
      lastReceived,
    },
    sourceCountAnswer: {
      ...describeReadFailure({
        error: recordSourceNamesError,
        hasAnswer: hasRecordSourceNamesAnswer,
      }),
      isLoading: isRecordSourceNamesLoading,
      isRequesting: isRecordSourceNamesRequesting,
      sourceCount: recordSourceNames?.sourceCount ?? null,
    },
  };
};

export default useRecordSourceAnswers;
