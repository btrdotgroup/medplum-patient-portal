import type { Appointment } from "@medplum/fhirtypes";
import type { ImperativeMethods } from "baseui/select";
import { useCallback, useEffect, useRef, useState } from "react";

import { useBookingContext } from "../../contexts";
import type {
  AsynchronousOperationError,
  Nullable,
  OpenTime,
  OpenTimes,
  OpenTimeSearch,
} from "../../types";
import type { BookableClinician, BookableVisit } from "./bookable-clinician";
import { groupOpenTimes } from "./open-time";

export type BookingStepName = "booked" | "details" | "review";

const TAKEN_TIME_MESSAGE = "That time was just taken. Choose another time.";

const CHOOSE_TIME_MESSAGE = "Choose a time";

const PASSED_TIME_MESSAGE = "That time has passed. Choose another time.";

const hasPassed = ({ start }: OpenTime): boolean =>
  Date.parse(start) <= Date.now();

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

const settleFailedBooking = async (
  openTime: OpenTime,
  loadOpenTimes: () => Promise<Nullable<OpenTimes>>,
  findBookedAppointment: (openTime: OpenTime) => Promise<Nullable<Appointment>>,
) => {
  const [openTimes, booked] = await Promise.allSettled([
    loadOpenTimes(),
    findBookedAppointment(openTime),
  ]);
  const isStillOpen =
    openTimes.status === "fulfilled" &&
    Boolean(
      openTimes.value?.appointments.some(
        ({ start }) => start === openTime.start,
      ),
    );
  return {
    bookedAppointment: booked.status === "fulfilled" ? booked.value : null,
    isTaken: openTimes.status === "fulfilled" && !isStillOpen,
  };
};

const useBookingSubmission = (
  visit: BookableVisit,
  openTime: OpenTime | undefined,
  onTaken: () => void,
  onPassed: () => void,
  loadOpenTimes: () => Promise<Nullable<OpenTimes>>,
) => {
  const { bookAppointment, findBookedAppointment } = useBookingContext();
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookedAppointment, setBookedAppointment] =
    useState<Nullable<Appointment>>(null);

  const confirmBooking = async () => {
    if (!openTime) {
      return;
    }
    if (hasPassed(openTime)) {
      onPassed();
      return;
    }
    setIsBooking(true);
    setBookingError("");
    try {
      setBookedAppointment(
        await bookAppointment({
          description: visit.name,
          openTime,
          service: visit.service,
        }),
      );
    } catch (error) {
      const outcome = await settleFailedBooking(
        openTime,
        loadOpenTimes,
        findBookedAppointment,
      );
      if (outcome.bookedAppointment) {
        setBookedAppointment(outcome.bookedAppointment);
      } else if (outcome.isTaken) {
        onTaken();
      } else {
        setBookingError((error as AsynchronousOperationError).message);
      }
    } finally {
      setIsBooking(false);
    }
  };

  return { bookedAppointment, bookingError, confirmBooking, isBooking };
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

const useBookingDialog = (clinician: BookableClinician) => {
  const [step, setStep] = useState<BookingStepName>("details");
  const choices = useBookingChoices(clinician);
  const { askForTime, clearOpenTime, openTimeIdentifier, visit } = choices;
  const { hasOpenTimesFailed, loadOpenTimes, openTimeDays } = useOpenTimes({
    scheduleReference: clinician.scheduleReference,
    serviceReference: visit.reference,
  });
  const openTime = openTimeDays
    ?.flatMap(({ times }) => times)
    .find(({ identifier }) => identifier === openTimeIdentifier);

  const showTimeTaken = () => {
    clearOpenTime(TAKEN_TIME_MESSAGE);
    setStep("details");
  };

  const showTimePassed = () => {
    clearOpenTime(PASSED_TIME_MESSAGE);
    setStep("details");
    void Promise.allSettled([loadOpenTimes()]);
  };

  const submission = useBookingSubmission(
    visit,
    openTime?.appointment,
    showTimeTaken,
    showTimePassed,
    loadOpenTimes,
  );

  const reviewBooking = () => {
    if (!openTime) {
      askForTime();
    } else if (hasPassed(openTime.appointment)) {
      showTimePassed();
    } else {
      setStep("review");
    }
  };

  return {
    ...choices,
    ...submission,
    hasOpenTimesFailed,
    loadOpenTimes,
    openTime,
    openTimeDays,
    returnToDetails: () => setStep("details"),
    reviewBooking,
    step: submission.bookedAppointment ? "booked" : step,
  };
};

export default useBookingDialog;
