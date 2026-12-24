import { Button, KIND, SIZE } from "baseui/button";
import type { FC } from "react";

import { RouterLink } from "../../components";
import routes, { HEADING_FOCUS_STATE } from "../../constants/routes";

const ROUTER_LINK_OVERRIDES = {
  BaseButton: { props: { $as: RouterLink, state: HEADING_FOCUS_STATE } },
};

const SignedOutLinkButtons: FC = () => (
  <>
    <Button
      href={routes.FORGOT_PASSWORD}
      size={SIZE.compact}
      overrides={ROUTER_LINK_OVERRIDES}
      data-testid="forgot-password-link"
    >
      Send a new link
    </Button>
    <Button
      href={routes.SIGN_IN}
      kind={KIND.tertiary}
      size={SIZE.compact}
      overrides={ROUTER_LINK_OVERRIDES}
      data-testid="sign-in-link"
    >
      Sign in
    </Button>
  </>
);

export default SignedOutLinkButtons;
