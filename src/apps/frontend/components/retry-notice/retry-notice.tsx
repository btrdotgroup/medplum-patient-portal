import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import type { FC } from "react";

import type { Nullable } from "../../types";
import RetryStatus from "../retry-status/retry-status";

interface RetryNoticeProperties {
  hasFailedAgain: boolean;
  isRetrying: boolean;
  label: string;
  message: Nullable<string>;
  retry: () => Promise<void>;
  retryTestIdentifier: string;
  testIdentifier: string;
}

const RetryNotice: FC<RetryNoticeProperties> = ({
  hasFailedAgain,
  isRetrying,
  label,
  message,
  retry,
  retryTestIdentifier,
  testIdentifier,
}) =>
  message === null ? null : (
    <>
      <Block role="alert" data-testid={testIdentifier}>
        <Banner
          kind={KIND.negative}
          action={{ label: "Try again", onClick: () => void retry() }}
          overrides={{
            Root: { props: { "aria-label": label } },
            TrailingButtonContainer: {
              props: { "data-testid": retryTestIdentifier },
            },
          }}
        >
          {message}
        </Banner>
      </Block>
      <RetryStatus
        hasFailedAgain={hasFailedAgain}
        isRetrying={isRetrying}
        testIdentifier={`${retryTestIdentifier}-status`}
      />
    </>
  );

export default RetryNotice;
