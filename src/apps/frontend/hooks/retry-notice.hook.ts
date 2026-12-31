import { useState, type RefObject } from "react";

import type { RetryableRequest } from "../types";
import useFocusAfterRetry from "./focus-after-retry.hook";

interface RetryNoticeSource {
  focusTargetReference: RefObject<HTMLElement>;
  requests: RetryableRequest[];
}

const useRetryNotice = ({
  focusTargetReference,
  requests,
}: RetryNoticeSource) => {
  const failedRequests = requests.filter(({ error }) => error !== null);
  const failureMessage = failedRequests[0]?.error?.message ?? null;
  const [messageOnRetry, setMessageOnRetry] = useState(failureMessage);
  const { isRetrying, retryFailures, retryWithFocus } = useFocusAfterRetry({
    focusTargetReference,
    hasFailed: failureMessage !== null,
    retries: failedRequests.map(({ retry }) => retry),
  });
  const message = isRetrying ? messageOnRetry : failureMessage;
  const hasFailedAgain = failedRequests.some(
    ({ error }) =>
      retryFailures.includes(error) && error?.message === failureMessage,
  );

  const retryWithNotice = async () => {
    setMessageOnRetry(message);
    await retryWithFocus();
  };

  return { hasFailedAgain, isRetrying, message, retry: retryWithNotice };
};

export default useRetryNotice;
