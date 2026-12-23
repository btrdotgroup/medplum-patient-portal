import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RouterLink } from "../../components";
import routes, { HEADING_FOCUS_STATE } from "../../constants/routes";

interface ForgotPasswordAnswerProperties {
  onAskAgain: () => void;
}

const ForgotPasswordAnswer: FC<ForgotPasswordAnswerProperties> = ({
  onAskAgain,
}) => (
  <>
    <ParagraphSmall marginTop="0" data-testid="forgot-password-answer">
      If the email you entered has an account, we have sent it a link to choose
      a new password. The link works once, for one hour, and a newer link
      replaces it.
    </ParagraphSmall>
    <ParagraphSmall>
      No email after a few minutes? Look in your spam folder, and check that you
      entered the email of your account.
    </ParagraphSmall>
    <Block display="flex" flexWrap gridGap="scale300">
      <Button
        href={routes.SIGN_IN}
        size={SIZE.compact}
        overrides={{
          BaseButton: {
            props: { $as: RouterLink, state: HEADING_FOCUS_STATE },
          },
        }}
        data-testid="sign-in-link"
      >
        Sign in
      </Button>
      <Button
        type="button"
        kind={KIND.tertiary}
        size={SIZE.compact}
        onClick={onAskAgain}
        data-testid="ask-again"
      >
        Enter your email again
      </Button>
    </Block>
  </>
);

export default ForgotPasswordAnswer;
