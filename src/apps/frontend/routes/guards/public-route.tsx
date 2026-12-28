import { Navigate, Outlet, useLocation } from "react-router";

import routes from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";
import { useStateAfterSignIn } from "../../hooks";
import { readReturnLocation, removeReturnLocation } from "../../utilities";

export const PublicRoute = () => {
  const { hasPatientSignedOut, isUserAuthenticated } =
    useAuthenticationContext();
  const { state } = useLocation();
  const returnLocation = readReturnLocation(state);
  const { stateAfterSignIn } = useStateAfterSignIn(returnLocation?.state);
  if (isUserAuthenticated) {
    return (
      <Navigate
        to={returnLocation?.path ?? routes.HOME}
        state={stateAfterSignIn}
        replace
      />
    );
  }
  return hasPatientSignedOut && returnLocation ? (
    <Navigate to={routes.SIGN_IN} state={removeReturnLocation(state)} replace />
  ) : (
    <Outlet />
  );
};
