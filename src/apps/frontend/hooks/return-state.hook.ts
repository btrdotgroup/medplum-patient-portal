import { useMemo } from "react";
import { useLocation } from "react-router";

import { useAuthenticationContext } from "../contexts";
import { keepReturnLocation } from "../utilities";

const useReturnState = () => {
  const location = useLocation();
  const { hasPatientSignedOut, lastPatientIdentifier, lastRecordIdentifier } =
    useAuthenticationContext();

  return useMemo(
    () =>
      hasPatientSignedOut
        ? null
        : keepReturnLocation(location, {
            lastPatientIdentifier,
            lastRecordIdentifier,
          }),
    [
      hasPatientSignedOut,
      lastPatientIdentifier,
      lastRecordIdentifier,
      location,
    ],
  );
};

export default useReturnState;
