import type { ImperativeMethods } from "baseui/select";
import { useCallback, useEffect, useRef, useState } from "react";

import { useBookingContext } from "../../contexts";
import type { Nullable, OpenTime, OpenTimeSearch } from "../../types";
import type { BookableClinician } from "./bookable-clinician";
import useBookingSubmission, { hasPassed } from "./booking-submission.hook";
import { groupOpenTimes } from "./open-time";

export type BookingStepName = "booked" | "details" | "review";

const TAKEN_TIME_MESSAGE = "That time was just taken. Choose another time.";

const CHOOSE_TIME_MESSAGE = "Choose a time";

const PASSED_TIME_MESSAGE = "That time has passed. Choose another time.";

const isSearchFor = (
  search: OpenTimeSearch | null,
  { scheduleReference, serviceReference }: OpenTimeSearch,
) =>
  search?.scheduleReference === scheduleReference &&
  search.serviceReference === serviceReference;

const useOpenTimes = (search: OpenTimeSearch) => {
  const { findOpenTimes, openTimesState } = useBookingContext();
  const { scheduleReference, serviceReference } = search;

  const loadOpenTimes = useCallback(
    () => findOpenTimes({ scheduleReference, serviceReference }),
    [findOpenTimes, scheduleReference, serviceReference],
  );

  useEffect(() => {
    void Promise.allSettled([loadOpenTimes()]);
  }, [loadOpenTimes]);

  const isCurrent =
    !openTimesState.isRequesting && isSearchFor(openTimesState.result, search);
  return {
    hasOpenTimesFailed: openTimesState.error !== null,
    loadOpenTimes,
    openTimeDays: isCurrent
      ? groupOpenTimes(openTimesState.result?.appointments ?? [])
      : null,
  };
};

const useBookingChoices = (clinician: BookableClinician) => {
  const [visitReference, setVisitReference] = useState(
    clinician.visits[0]?.reference ?? "",
  );
  const [openTimeIdentifier, setOpenTimeIdentifier] = useState("");
  const [timeError, setTimeError] = useState("");
  const timeInputReference = useRef<ImperativeMethods>(null);
  const visit =
    clinician.visits.find(({ reference }) => reference === visitReference) ??
    clinician.visits[0];

  const chooseVisit = (reference: string) => {
    setVisitReference(reference);
    setOpenTimeIdentifier("");
    setTimeError("");
  };

  const chooseOpenTime = (identifier: string) => {
    setOpenTimeIdentifier(identifier);
    setTimeError("");
  };

  const clearOpenTime = (message: string) => {
    setOpenTimeIdentifier("");
    setTimeError(message);
  };

  const askForTime = () => {
    setTimeError(CHOOSE_TIME_MESSAGE);
    timeInputReference.current?.focus();
  };

  return {
    askForTime,
    chooseOpenTime,
    chooseVisit,
    clearOpenTime,
    openTimeIdentifier,
    timeError,
    timeInputReference,
    visit,
  };
};

const useRetries = (
  confirmBooking: () => Promise<void>,
  loadOpenTimes: () => Promise<unknown>,
) => {
  const stepTitleReference = useRef<HTMLHeadingElement | null>(null);
  const focusStepTitle = useCallback((title: HTMLHeadingElement | null) => {
    stepTitleReference.current = title;
    title?.focus();
  }, []);
  return {
    focusStepTitle,
    retryBooking: () => {
      stepTitleReference.current?.focus();
      void confirmBooking();
    },
    retryOpenTimes: () => void Promise.allSettled([loadOpenTimes()]),
  };
};

const useBookingDialog = (clinician: BookableClinician) => {
  const [step, setStep] = useState<BookingStepName>("details");
  const [reviewedTime, setReviewedTime] = useState<Nullable<OpenTime>>(null);
  const choices = useBookingChoices(clinician);
  const { askForTime, clearOpenTime, openTimeIdentifier, visit } = choices;
  const { hasOpenTimesFailed, loadOpenTimes, openTimeDays } = useOpenTimes({
    scheduleReference: clinician.scheduleReference,
    serviceReference: visit.reference,
  });
  const openTime = openTimeDays
    ?.flatMap(({ times }) => times)
    .find(({ identifier }) => identifier === openTimeIdentifier);

  const submission = useBookingSubmission(
    visit,
    reviewedTime,
    () => showDetails(TAKEN_TIME_MESSAGE),
    () => showTimePassed(),
    loadOpenTimes,
  );

  const showDetails = (timeMessage = "") => {
    if (timeMessage) {
      clearOpenTime(timeMessage);
    }
    submission.clearBookingError();
    setStep("details");
  };

  const showTimePassed = () => {
    showDetails(PASSED_TIME_MESSAGE);
    void Promise.allSettled([loadOpenTimes()]);
  };

  const reviewBooking = () => {
    if (!openTime) {
      askForTime();
    } else if (hasPassed(openTime.appointment)) {
      showTimePassed();
    } else {
      setReviewedTime(openTime.appointment);
      setStep("review");
    }
  };

  return {
    ...choices,
    ...submission,
    hasOpenTimesFailed,
    loadOpenTimes,
    openTimeDays,
    ...useRetries(submission.confirmBooking, loadOpenTimes),
    returnToDetails: () => showDetails(),
    reviewBooking,
    reviewedTime,
    step: submission.bookedAppointment ? "booked" : step,
  };
};

export default useBookingDialog;
