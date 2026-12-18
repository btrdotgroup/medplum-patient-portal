import { Navigate, Outlet, useLocation } from "react-router";

import routes from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";
import { readReturnLocation, removeReturnLocation } from "../../utilities";

export const PublicRoute = () => {
  const { hasPatientSignedOut, isUserAuthenticated } =
    useAuthenticationContext();
  const { state } = useLocation();
  const returnLocation = readReturnLocation(state);
  if (isUserAuthenticated) {
    return (
      <Navigate
        to={returnLocation?.path ?? routes.HOME}
        state={returnLocation?.state}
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
