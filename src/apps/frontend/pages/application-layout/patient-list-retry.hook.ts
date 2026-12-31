import type { ImperativeMethods } from "baseui/select";
import { useEffect, useRef, useState } from "react";

import { collectFailures } from "../../utilities";

const usePatientListRetry = (listPatients: () => Promise<unknown>) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryFailures, setRetryFailures] = useState<unknown[]>([]);
  const isSwitcherFocusDue = useRef(false);
  const switcherControlReference = useRef<ImperativeMethods>(null);

  useEffect(() => {
    if (!isRetrying && isSwitcherFocusDue.current) {
      isSwitcherFocusDue.current = false;
      if (document.activeElement === document.body) {
        switcherControlReference.current?.focus();
      }
    }
  }, [isRetrying]);

  const retryPatientList = async () => {
    setIsRetrying(true);
    setRetryFailures(await collectFailures([listPatients()]));
    isSwitcherFocusDue.current = true;
    setIsRetrying(false);
  };

  return {
    isRetrying,
    retryFailures,
    retryPatientList,
    switcherControlReference,
  };
};

export default usePatientListRetry;
