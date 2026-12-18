import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

import { useRecordAddress } from "../../hooks";
import { addRecordIdentifier } from "../../utilities";

const useRecordChoiceCleanup = () => {
  const { hash, search, state } = useLocation();
  const navigate = useNavigate();
  const {
    entryState,
    isAddressForAnotherRecord,
    isRecordIdentifierMissing,
    removeRecordChoices,
    selectedRecordIdentifier,
  } = useRecordAddress();

  useEffect(() => {
    if (isAddressForAnotherRecord) {
      void navigate(
        {
          hash,
          search: removeRecordChoices(new URLSearchParams(search)).toString(),
        },
        { replace: true, state: entryState },
      );
    } else if (isRecordIdentifierMissing) {
      void navigate(
        { hash, search },
        {
          replace: true,
          state: addRecordIdentifier(state, selectedRecordIdentifier),
        },
      );
    }
  }, [
    entryState,
    hash,
    isAddressForAnotherRecord,
    isRecordIdentifierMissing,
    navigate,
    removeRecordChoices,
    search,
    selectedRecordIdentifier,
    state,
  ]);

  return { isAddressForAnotherRecord };
};

export default useRecordChoiceCleanup;
