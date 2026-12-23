import { useLayoutEffect } from "react";
import { matchPath, Outlet, useLocation } from "react-router";

import { PAGES_WITH_RECAPTCHA } from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";
import { SessionLoading } from "../../pages";

export const FreshPageAfterRecaptcha = () => {
  const { isRecaptchaInPage, isSignUpLoading } = useAuthenticationContext();
  const { pathname } = useLocation();
  const isFreshPageDue =
    !PAGES_WITH_RECAPTCHA.some((page) => matchPath(page, pathname)) &&
    isRecaptchaInPage();

  useLayoutEffect(() => {
    if (isFreshPageDue && !isSignUpLoading) {
      window.location.reload();
    }
  }, [isFreshPageDue, isSignUpLoading]);

  return isFreshPageDue ? <SessionLoading /> : <Outlet />;
};
