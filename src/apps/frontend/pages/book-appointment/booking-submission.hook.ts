import type { Appointment } from "@medplum/fhirtypes";
import { useState } from "react";

import { useBookingContext } from "../../contexts";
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
  findEarlierBooking: FindBookedAppointment;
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
  const isUnverified = booked.status === "rejected" && !isStillOpen;
  return {
    bookedAppointment: booked.status === "fulfilled" ? booked.value : null,
    bookingError: isUnverified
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
    requests.findEarlierBooking(search),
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

const useEarlierBookingCheck = (
  findBookedAppointment: FindBookedAppointment,
) => {
  const [failedStart, setFailedStart] = useState("");
  return {
    findEarlierBooking: async (search: BookedAppointmentSearch) =>
      failedStart === search.openTime.start
        ? withinLookupTimeLimit(findBookedAppointment(search))
        : null,
    rememberFailedBooking: ({ openTime }: BookedAppointmentSearch) =>
      setFailedStart(openTime.start),
  };
};

const useBookingOutcome = (
  onTaken: () => void,
  rememberFailedBooking: (search: BookedAppointmentSearch) => void,
) => {
  const [bookingError, setBookingError] = useState("");
  const [bookedAppointment, setBookedAppointment] =
    useState<Nullable<Appointment>>(null);
  return {
    bookedAppointment,
    bookingError,
    clearBookingError: () => setBookingError(""),
    showOutcome: (search: BookedAppointmentSearch, outcome: BookingOutcome) => {
      if (outcome.bookedAppointment) {
        setBookedAppointment(outcome.bookedAppointment);
        return;
      }
      rememberFailedBooking(search);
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
  openTime: OpenTime | undefined,
  onTaken: () => void,
  onPassed: () => void,
  loadOpenTimes: () => Promise<Nullable<OpenTimes>>,
) => {
  const { bookAppointment, findBookedAppointment } = useBookingContext();
  const { findEarlierBooking, rememberFailedBooking } = useEarlierBookingCheck(
    findBookedAppointment,
  );
  const { showOutcome, ...outcome } = useBookingOutcome(
    onTaken,
    rememberFailedBooking,
  );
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
      showOutcome(
        search,
        await submitBooking(search, visit, {
          bookAppointment,
          findBookedAppointment,
          findEarlierBooking,
          loadOpenTimes,
        }),
      );
    } finally {
      setIsBooking(false);
    }
  };

  return { ...outcome, confirmBooking, isBooking };
};

export default useBookingSubmission;
