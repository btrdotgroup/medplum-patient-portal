import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

interface RetryStatusProperties {
  hasFailedAgain: boolean;
  hasLoadingButton?: boolean;
  isRetrying: boolean;
  testIdentifier: string;
}

const RetryStatus: FC<RetryStatusProperties> = ({
  hasFailedAgain,
  hasLoadingButton = false,
  isRetrying,
  testIdentifier,
}) => {
  const outcome =
    hasFailedAgain && !isRetrying ? "Tried again. It did not work." : "";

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
