import { useEffect, useRef, useState, type RefObject } from "react";

import useFocusRecovery from "./focus-recovery.hook";

interface FocusAfterRetrySource {
  focusTargetReference: RefObject<HTMLElement>;
  hasFailed: boolean;
  retry: () => Promise<unknown>;
}

const useFocusAfterRetry = ({
  focusTargetReference,
  hasFailed,
  retry,
}: FocusAfterRetrySource) => {
  const { recoverFocus, rememberPlace } = useFocusRecovery();
  const [isRetrying, setIsRetrying] = useState(false);
  const [hasRetried, setHasRetried] = useState(false);
  const isFocusDue = useRef(false);

  useEffect(() => {
    if (!isRetrying && isFocusDue.current) {
      isFocusDue.current = false;
      if (!hasFailed) {
        recoverFocus(focusTargetReference.current);
      }
    }
  }, [focusTargetReference, hasFailed, isRetrying, recoverFocus]);

  const retryWithFocus = async () => {
    if (isRetrying) {
      return;
    }
    rememberPlace();
    setIsRetrying(true);
    await retry();
    isFocusDue.current = true;
    setHasRetried(true);
    setIsRetrying(false);
  };

  return { hasRetried, isRetrying, retryWithFocus };
};

export default useFocusAfterRetry;
