import { ParagraphSmall } from "baseui/typography";
import { useState, type FC } from "react";

import type { Nullable } from "../../types";

interface RetryStatusProperties {
  hasLoadingButton?: boolean;
  isRetrying: boolean;
  message: string;
  testIdentifier: string;
}

interface LastTry {
  failureMessage: Nullable<string>;
  isRetrying: boolean;
}

const useHasFailedAgain = (isRetrying: boolean, message: string): boolean => {
  const [lastTry, setLastTry] = useState<LastTry>({
    failureMessage: null,
    isRetrying: false,
  });
  if (isRetrying !== lastTry.isRetrying) {
    setLastTry({ failureMessage: isRetrying ? null : message, isRetrying });
  }
  return !isRetrying && lastTry.failureMessage === message;
};

const RetryStatus: FC<RetryStatusProperties> = ({
  hasLoadingButton = false,
  isRetrying,
  message,
  testIdentifier,
}) => {
  const outcome = useHasFailedAgain(isRetrying, message)
    ? "Tried again. It did not work."
    : "";

  if (hasLoadingButton) {
    return (
      <span
        role="status"
        className="visually-hidden"
        data-testid={testIdentifier}
      >
        {outcome}
      </span>
    );
  }
  const status = isRetrying ? "Trying again…" : outcome;
  return (
    <ParagraphSmall
      role="status"
      marginTop="0"
      marginBottom={status ? "scale600" : "0"}
      marginLeft="scale600"
      marginRight="scale600"
      color="contentSecondary"
      data-testid={testIdentifier}
    >
      {status}
    </ParagraphSmall>
  );
};

export default RetryStatus;
