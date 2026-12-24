import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import type { FC } from "react";

interface HomeOverviewErrorProperties {
  message: string;
  onRetry: () => Promise<void>;
}

const HomeOverviewError: FC<HomeOverviewErrorProperties> = ({
  message,
  onRetry,
}) => (
  <Block role="alert" data-testid="home-overview-error">
    <Banner
      kind={KIND.negative}
      action={{ label: "Try again", onClick: onRetry }}
      overrides={{
        Root: { props: { "aria-label": "Home overview error" } },
        TrailingButtonContainer: {
          props: { "data-testid": "home-overview-retry" },
        },
      }}
    >
      {message}
    </Banner>
  </Block>
);

export default HomeOverviewError;
