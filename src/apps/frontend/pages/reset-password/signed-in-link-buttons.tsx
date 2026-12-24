import { Button, KIND, SIZE } from "baseui/button";
import type { FC } from "react";
import { useNavigate } from "react-router";

import routes, { HEADING_FOCUS_STATE } from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";

const SignedInLinkButtons: FC = () => {
  const { isSignOutLoading, signOut } = useAuthenticationContext();
  const navigate = useNavigate();

  const signOutAndOpen = async (page: string) => {
    await signOut();
    await navigate(page, { state: HEADING_FOCUS_STATE });
  };

  return (
    <>
      <Button
        type="button"
        size={SIZE.compact}
        isLoading={isSignOutLoading}
        onClick={() => signOutAndOpen(routes.FORGOT_PASSWORD)}
        data-testid="sign-out-and-send-link"
      >
        Sign out and send a new link
      </Button>
      <Button
        type="button"
        kind={KIND.tertiary}
        size={SIZE.compact}
        isLoading={isSignOutLoading}
        onClick={() => signOutAndOpen(routes.SIGN_IN)}
        data-testid="sign-out-and-sign-in"
      >
        Sign out and sign in
      </Button>
    </>
  );
};

export default SignedInLinkButtons;
