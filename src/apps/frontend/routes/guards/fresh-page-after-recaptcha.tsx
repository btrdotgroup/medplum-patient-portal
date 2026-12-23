import { useLayoutEffect } from "react";
import { matchRoutes, Outlet, useLocation } from "react-router";

import { PAGES_WITH_RECAPTCHA } from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";
import { SessionLoading } from "../../pages";

const RECAPTCHA_ROUTES = PAGES_WITH_RECAPTCHA.map((path) => ({ path }));

export const FreshPageAfterRecaptcha = () => {
  const { isRecaptchaInPage, isSignUpLoading } = useAuthenticationContext();
  const location = useLocation();
  const isFreshPageDue =
    matchRoutes(RECAPTCHA_ROUTES, location) === null && isRecaptchaInPage();

  useLayoutEffect(() => {
    if (isFreshPageDue && !isSignUpLoading) {
      window.location.reload();
    }
  }, [isFreshPageDue, isSignUpLoading]);

  return isFreshPageDue ? <SessionLoading /> : <Outlet />;
};
