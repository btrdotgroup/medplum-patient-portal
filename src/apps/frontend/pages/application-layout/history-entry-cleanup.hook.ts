import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

import { HEADING_FOCUS_STATE } from "../../constants/routes";
import { useRecordAddress } from "../../hooks";
import { addRecordIdentifier, hasRouteState } from "../../utilities";

const removeHeadingFocus = (state: object) =>
  Object.fromEntries(
    Object.entries(state).filter(
      ([key]) => !Object.hasOwn(HEADING_FOCUS_STATE, key),
    ),
  );

const useHistoryEntryCleanup = () => {
  const { hash, search, state } = useLocation();
  const navigate = useNavigate();
  const {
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
        {
          replace: true,
          state: addRecordIdentifier(state, selectedRecordIdentifier),
        },
      );
      return;
    }
    const hasHeadingFocus = hasRouteState(state, HEADING_FOCUS_STATE);
    if (hasHeadingFocus || isRecordIdentifierMissing) {
      const keptState = hasHeadingFocus ? removeHeadingFocus(state) : state;
      void navigate(
        { hash, search },
        {
          replace: true,
          state: isRecordIdentifierMissing
            ? addRecordIdentifier(keptState, selectedRecordIdentifier)
            : keptState,
        },
      );
    }
  }, [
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

export default useHistoryEntryCleanup;
