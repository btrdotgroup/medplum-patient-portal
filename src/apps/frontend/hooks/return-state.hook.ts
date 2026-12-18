import { useMemo } from "react";
import { useLocation } from "react-router";

import { useAuthenticationContext } from "../contexts";
import { keepReturnLocation, readLastRecordIdentifier } from "../utilities";

const useReturnState = () => {
  const location = useLocation();
  const { hasPatientSignedOut, lastPatientIdentifier } =
    useAuthenticationContext();
  const lastRecordIdentifier = readLastRecordIdentifier();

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
