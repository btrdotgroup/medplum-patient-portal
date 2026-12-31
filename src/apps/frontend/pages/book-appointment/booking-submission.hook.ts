import type { Appointment } from "@medplum/fhirtypes";
import { useState } from "react";

import { useAppointmentContext, useBookingContext } from "../../contexts";
import { useRecordOwner } from "../../hooks";
import {
  AsynchronousOperationError,
  type BookedAppointmentSearch,
  type Booking,
  type Nullable,
  type OpenTime,
  type OpenTimes,
} from "../../types";
import type { BookableVisit } from "./bookable-clinician";

const LOOKUP_TIME_LIMIT_IN_MILLISECONDS = 15 * 1000;

const UNVERIFIED_BOOKING_MESSAGE =
  "Could not check whether this visit was booked. Look under Upcoming in Appointments before you book it again.";

type FindBookedAppointment = (
  search: BookedAppointmentSearch,
) => Promise<Nullable<Appointment>>;

export const hasPassed = ({ start }: OpenTime): boolean =>
  Date.parse(start) <= Date.now();

const withinLookupTimeLimit = async <Result>(
  lookup: Promise<Result>,
): Promise<Result> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeLimit = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new AsynchronousOperationError(UNVERIFIED_BOOKING_MESSAGE)),
      LOOKUP_TIME_LIMIT_IN_MILLISECONDS,
    );
  });
  try {
    return await Promise.race([lookup, timeLimit]);
  } finally {
    clearTimeout(timer);
  }
};

interface BookingOutcome {
  bookedAppointment: Nullable<Appointment>;
  bookingError: string;
  isTaken: boolean;
}

interface BookingRequests {
  bookAppointment: (booking: Booking) => Promise<Nullable<Appointment>>;
  findBookedAppointment: FindBookedAppointment;
  loadOpenTimes: () => Promise<Nullable<OpenTimes>>;
}

const settleFailedBooking = async (
  search: BookedAppointmentSearch,
  error: unknown,
  { findBookedAppointment, loadOpenTimes }: BookingRequests,
): Promise<BookingOutcome> => {
  const [openTimes, booked] = await Promise.allSettled([
    withinLookupTimeLimit(loadOpenTimes()),
    withinLookupTimeLimit(findBookedAppointment(search)),
  ]);
  const hasOpenTimes = openTimes.status === "fulfilled";
  const isStillOpen =
    hasOpenTimes &&
    Boolean(
      openTimes.value?.appointments.some(
        ({ start }) => start === search.openTime.start,
      ),
    );
  return {
    bookedAppointment: booked.status === "fulfilled" ? booked.value : null,
    bookingError:
      booked.status === "rejected"
        ? UNVERIFIED_BOOKING_MESSAGE
        : (error as AsynchronousOperationError).message,
    isTaken: hasOpenTimes && !isStillOpen && booked.status === "fulfilled",
  };
};

const submitBooking = async (
  search: BookedAppointmentSearch,
  { name, site }: BookableVisit,
  requests: BookingRequests,
): Promise<BookingOutcome> => {
  const [earlierBooking] = await Promise.allSettled([
    withinLookupTimeLimit(requests.findBookedAppointment(search)),
  ]);
  if (earlierBooking.status === "rejected") {
    return {
      bookedAppointment: null,
      bookingError: UNVERIFIED_BOOKING_MESSAGE,
      isTaken: false,
    };
  }
  try {
    return {
      bookedAppointment:
        earlierBooking.value ??
        (await requests.bookAppointment({
          ...search,
          description: name,
          site,
        })),
      bookingError: "",
      isTaken: false,
    };
  } catch (error) {
    return settleFailedBooking(search, error, requests);
  }
};

const useBookingOutcome = (onTaken: () => void) => {
  const [bookingError, setBookingError] = useState("");
  const [bookedAppointment, setBookedAppointment] =
    useState<Nullable<Appointment>>(null);
  return {
    bookedAppointment,
    bookingError,
    clearBookingError: () => setBookingError(""),
    showOutcome: (outcome: BookingOutcome) => {
      if (outcome.bookedAppointment) {
        setBookedAppointment(outcome.bookedAppointment);
        return;
      }
      if (outcome.isTaken) {
        onTaken();
      } else {
        setBookingError(outcome.bookingError);
      }
    },
  };
};

const useBookingSubmission = (
  visit: BookableVisit,
  openTime: Nullable<OpenTime>,
  onTaken: () => void,
  onPassed: () => void,
  loadOpenTimes: () => Promise<Nullable<OpenTimes>>,
) => {
  const { bookAppointment, findBookedAppointment } = useBookingContext();
  const { getNextAppointment } = useAppointmentContext();
  const { patientReference } = useRecordOwner();
  const { showOutcome, ...outcome } = useBookingOutcome(onTaken);
  const [isBooking, setIsBooking] = useState(false);

  const confirmBooking = async () => {
    if (!openTime) {
      return;
    }
    if (hasPassed(openTime)) {
      onPassed();
      return;
    }
    const search = { openTime, service: visit.service };
    setIsBooking(true);
    outcome.clearBookingError();
    try {
      const bookingOutcome = await submitBooking(search, visit, {
        bookAppointment,
        findBookedAppointment,
        loadOpenTimes,
      });
      showOutcome(bookingOutcome);
      if (bookingOutcome.bookedAppointment) {
        void Promise.allSettled([getNextAppointment(patientReference)]);
      }
    } finally {
      setIsBooking(false);
    }
  };

  return { ...outcome, confirmBooking, isBooking };
};

export default useBookingSubmission;
