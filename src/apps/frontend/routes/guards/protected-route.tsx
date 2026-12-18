import { Suspense, useEffect, useLayoutEffect, useRef } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router";

import routes from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";
import { useReturnState } from "../../hooks";
import { Landing, SessionLoading } from "../../pages";

const useScrollToTopOnSignInChange = (isUserAuthenticated: boolean) => {
  const wasUserAuthenticated = useRef(isUserAuthenticated);
  useLayoutEffect(() => {
    if (wasUserAuthenticated.current === isUserAuthenticated) {
      return;
    }
    wasUserAuthenticated.current = isUserAuthenticated;
    window.scrollTo(0, 0);
  }, [isUserAuthenticated]);
};

const useRemoveSectionFromHomeAddress = (isUserAuthenticated: boolean) => {
  const { hash, pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const isSectionInHomeAddress =
    isUserAuthenticated && pathname === routes.HOME && hash !== "";

  useEffect(() => {
    if (isSectionInHomeAddress) {
      void navigate({ search }, { replace: true, state });
    }
  }, [isSectionInHomeAddress, navigate, search, state]);
};

export const ProtectedRoute = () => {
  const { isUserAuthenticated } = useAuthenticationContext();
  const { pathname } = useLocation();
  const returnState = useReturnState();
  useScrollToTopOnSignInChange(isUserAuthenticated);
  useRemoveSectionFromHomeAddress(isUserAuthenticated);
  if (isUserAuthenticated) {
    return <Outlet />;
  }
  return pathname === routes.HOME ? (
    <Suspense fallback={<SessionLoading />}>
      <Landing />
    </Suspense>
  ) : (
    <Navigate to={routes.SIGN_IN} state={returnState} replace />
  );
};
