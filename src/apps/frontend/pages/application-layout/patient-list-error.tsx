import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { ParagraphSmall } from "baseui/typography";
import type { FC, Ref } from "react";

import { RetryStatus } from "../../components";

const MESSAGE = "Could not load the records you can open.";

interface PatientListErrorProperties {
  isRetrying: boolean;
  onRetry: () => void;
  retryButtonReference: Ref<HTMLButtonElement>;
}

const PatientListError: FC<PatientListErrorProperties> = ({
  isRetrying,
  onRetry,
  retryButtonReference,
}) => (
  <>
    <Block
      role="alert"
      display="flex"
      alignItems="center"
      gridColumnGap="scale300"
      data-testid="patient-switcher-error"
    >
      <ParagraphSmall margin="0" color="contentSecondary">
        {MESSAGE}
      </ParagraphSmall>
      <Button
        ref={retryButtonReference}
        kind={KIND.tertiary}
        size={SIZE.compact}
        isLoading={isRetrying}
        onClick={onRetry}
        data-testid="patient-switcher-retry"
      >
        Try again
      </Button>
    </Block>
    <RetryStatus
      hasLoadingButton
      isRetrying={isRetrying}
      message={MESSAGE}
      testIdentifier="patient-switcher-retry-status"
    />
  </>
);

export default PatientListError;
