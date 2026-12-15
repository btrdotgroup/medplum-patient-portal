import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import type { FC } from "react";

interface CliniciansErrorProperties {
  onRetry: () => void;
}

const CliniciansError: FC<CliniciansErrorProperties> = ({ onRetry }) => (
  <Block role="alert" data-testid="booking-clinicians-error">
    <Banner
      kind={KIND.negative}
      action={{ label: "Try again", onClick: onRetry }}
      overrides={{
        Root: { props: { "aria-label": "Clinicians error" } },
        TrailingButtonContainer: {
          props: { "data-testid": "booking-clinicians-retry" },
        },
      }}
    >
      Could not load the clinicians who take bookings.
    </Banner>
  </Block>
);

export default CliniciansError;
