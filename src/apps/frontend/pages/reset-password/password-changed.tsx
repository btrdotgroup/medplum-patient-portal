import { Button, SIZE } from "baseui/button";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RouterLink } from "../../components";
import routes, { HEADING_FOCUS_STATE } from "../../constants/routes";

const PasswordChanged: FC = () => (
  <>
    <ParagraphSmall marginTop="0" data-testid="password-changed">
      Sign in with your new password. You are signed out everywhere you were
      signed in.
    </ParagraphSmall>
    <Button
      href={routes.SIGN_IN}
      size={SIZE.compact}
      overrides={{
        BaseButton: { props: { $as: RouterLink, state: HEADING_FOCUS_STATE } },
      }}
      data-testid="sign-in-link"
    >
      Sign in
    </Button>
  </>
);

export default PasswordChanged;
