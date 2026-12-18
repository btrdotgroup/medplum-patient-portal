import { useMemo } from "react";
import { useLocation, useSearchParams } from "react-router";

import { ROUTE_SEARCH_PARAMETER } from "../constants/routes";
import { usePatientContext } from "../contexts";
import { addRecordIdentifier, readRecordIdentifier } from "../utilities";

const RECORD_CHOICE_SEARCH_PARAMETERS = [
  ROUTE_SEARCH_PARAMETER.PLAN,
  ROUTE_SEARCH_PARAMETER.SEARCH,
  ROUTE_SEARCH_PARAMETER.SOURCE,
  ROUTE_SEARCH_PARAMETER.VISIT,
];

const removeRecordChoices = (searchParameters: URLSearchParams) => {
  const remainingParameters = new URLSearchParams(searchParameters);
  for (const name of RECORD_CHOICE_SEARCH_PARAMETERS) {
    remainingParameters.delete(name);
  }
  return remainingParameters;
};

const useRecordAddress = () => {
  const { state } = useLocation();
  const [searchParameters] = useSearchParams();
  const {
    selectedPatient: { id: selectedRecordIdentifier },
  } = usePatientContext();
  const addressRecordIdentifier = readRecordIdentifier(state);
  const hasRecordChoices = RECORD_CHOICE_SEARCH_PARAMETERS.some((name) =>
    searchParameters.has(name),
  );
  const entryState = useMemo(
    () => addRecordIdentifier(null, selectedRecordIdentifier),
    [selectedRecordIdentifier],
  );

  return {
    entryState,
    isAddressForAnotherRecord:
      hasRecordChoices &&
      addressRecordIdentifier !== undefined &&
      addressRecordIdentifier !== selectedRecordIdentifier,
    isRecordIdentifierMissing:
      hasRecordChoices && addressRecordIdentifier === undefined,
    removeRecordChoices,
    selectedRecordIdentifier,
  };
};

export default useRecordAddress;
