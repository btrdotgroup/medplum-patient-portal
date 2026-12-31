import { useEffect, useRef, useState, type RefObject } from "react";

import { collectFailures } from "../utilities";

interface FocusAfterRetrySource {
  focusTargetReference: RefObject<HTMLElement>;
  hasFailed: boolean;
  retries: (() => Promise<unknown>)[];
}

const useFocusAfterRetry = ({
  focusTargetReference,
  hasFailed,
  retries,
}: FocusAfterRetrySource) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const [hasRetried, setHasRetried] = useState(false);
  const [retryFailures, setRetryFailures] = useState<unknown[]>([]);
  const isFocusDue = useRef(false);

  useEffect(() => {
    if (!isRetrying && isFocusDue.current) {
      isFocusDue.current = false;
      if (!hasFailed && document.activeElement === document.body) {
        focusTargetReference.current?.focus();
      }
    }
  }, [focusTargetReference, hasFailed, isRetrying]);

  const retryWithFocus = async () => {
    if (isRetrying) {
      return;
    }
    setIsRetrying(true);
    setRetryFailures(await collectFailures(retries.map((retry) => retry())));
    isFocusDue.current = true;
    setHasRetried(true);
    setIsRetrying(false);
  };

  return { hasRetried, isRetrying, retryFailures, retryWithFocus };
};

export default useFocusAfterRetry;
