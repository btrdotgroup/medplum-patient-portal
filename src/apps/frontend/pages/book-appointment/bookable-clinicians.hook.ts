import { useEffect, useRef, useState } from "react";

import { useBookingContext } from "../../contexts";
import { useFocusAfterRetry, useReader } from "../../hooks";
import type { Nullable } from "../../types";
import { readOpenTimeWindow } from "../../utilities";
import {
  summarizeBookableClinicians,
  type BookableClinician,
} from "./bookable-clinician";

const useBookableClinicians = () => {
  const { bookingDirectoryState, listBookingDirectory } = useBookingContext();
  const { error, hasAnswer, result } = useReader(bookingDirectoryState);
  const [chosenClinician, setChosenClinician] =
    useState<Nullable<BookableClinician>>(null);
  const dialogOpenerReference = useRef<Nullable<HTMLButtonElement>>(null);

  useEffect(() => {
    void Promise.allSettled([listBookingDirectory()]);
  }, [listBookingDirectory]);

  useEffect(() => {
    if (!chosenClinician) {
      dialogOpenerReference.current?.focus();
    }
  }, [chosenClinician]);

  const listHeadingReference = useRef<HTMLHeadingElement>(null);
  const { isRetrying, retryFailures, retryWithFocus } = useFocusAfterRetry({
    focusTargetReference: listHeadingReference,
    hasFailed: error !== null,
    retries: [listBookingDirectory],
  });

  const chooseClinician = (
    clinician: BookableClinician,
    dialogOpener: HTMLButtonElement,
  ) => {
    dialogOpenerReference.current = dialogOpener;
    setChosenClinician(clinician);
  };

  return {
    chooseClinician,
    chosenClinician,
    clinicians: result
      ? summarizeBookableClinicians(result, readOpenTimeWindow())
      : [],
    closeDialog: () => setChosenClinician(null),
    hasAnswer,
    hasFailed: error !== null || isRetrying,
    hasFailedAgain: retryFailures.includes(error),
    isRetrying,
    listHeadingReference,
    retry: retryWithFocus,
  };
};

export default useBookableClinicians;
