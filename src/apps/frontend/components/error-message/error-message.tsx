import { Block } from "baseui/block";
import { Button, SIZE } from "baseui/button";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import { useEffect, useRef, type FC, type PropsWithChildren } from "react";

import { usePageTitle } from "../../hooks";

const TITLE = "Something went wrong";

interface ErrorMessageProperties {
  isRetryFocused?: boolean;
  onRetry: () => void;
}

const ErrorMessage: FC<PropsWithChildren<ErrorMessageProperties>> = ({
  children,
  isRetryFocused = false,
  onRetry,
}) => {
  const headingReference = useRef<HTMLHeadingElement>(null);
  const retryReference = useRef<HTMLButtonElement>(null);
  usePageTitle(TITLE);

  useEffect(() => {
    if (isRetryFocused) {
      retryReference.current?.focus();
    } else if (document.activeElement === document.body) {
      headingReference.current?.focus();
    }
  }, [isRetryFocused]);

  return (
    <Block role="alert" data-testid="page-error">
      <Block display="grid" gridGap="scale300">
        <HeadingMedium
          ref={headingReference}
          tabIndex={-1}
          as="h1"
          margin="0"
          data-testid="page-error-title"
        >
          {TITLE}
        </HeadingMedium>
        <ParagraphSmall margin="0" color="contentSecondary">
          We're sorry, but an unexpected error has occurred.
        </ParagraphSmall>
      </Block>
      <Block display="flex" flexWrap gridGap="scale300" paddingTop="scale600">
        <Button
          ref={retryReference}
          size={SIZE.compact}
          onClick={onRetry}
          data-testid="page-error-retry"
        >
          Try again
        </Button>
        {children}
      </Block>
    </Block>
  );
};

export default ErrorMessage;
