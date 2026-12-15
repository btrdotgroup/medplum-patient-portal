import { useMedplumContext } from "@medplum/react-hooks";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FC,
  type PropsWithChildren,
} from "react";

import {
  BookingAccessContext,
  BookingContext,
  usePatientContext,
} from "../contexts";
import { useAsynchronous, useAsynchronousResultState } from "../hooks";
import { BookingService } from "../services";
import type {
  Booking,
  BookedAppointmentSearch,
  OpenTimeSearch,
} from "../types";

const OPEN_TIME_DAYS = 14;

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const PROFILE_REFRESHED_EVENT = "profileRefreshed";

export const BookingAccessProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const bookingService = useMemo(() => new BookingService(medplum), [medplum]);
  const [isBookingAllowed, setIsBookingAllowed] = useState(
    bookingService.isBookingAllowed,
  );

  useEffect(() => {
    const readBookingAccess = () =>
      setIsBookingAllowed(bookingService.isBookingAllowed());
    readBookingAccess();
    medplum.addEventListener(PROFILE_REFRESHED_EVENT, readBookingAccess);
    return () =>
      medplum.removeEventListener(PROFILE_REFRESHED_EVENT, readBookingAccess);
  }, [bookingService, medplum]);

  const value = useMemo(() => ({ isBookingAllowed }), [isBookingAllowed]);

  return (
    <BookingAccessContext.Provider value={value}>
      {children}
    </BookingAccessContext.Provider>
  );
};

export const BookingProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const { accountPatient } = usePatientContext();
  const bookingService = useMemo(() => new BookingService(medplum), [medplum]);
  const { load: listBookingDirectory, state: bookingDirectoryState } =
    useAsynchronousResultState(bookingService.listBookingDirectory);
  const { load: loadOpenTimes, state: openTimesState } =
    useAsynchronousResultState(bookingService.findOpenTimes);
  const { asynchronousCallback: sendBooking } = useAsynchronous(
    bookingService.bookAppointment,
  );
  const { asynchronousCallback: searchBookedAppointment } = useAsynchronous(
    bookingService.findBookedAppointment,
  );

  const findOpenTimes = useCallback(
    async (search: OpenTimeSearch) => {
      const start = new Date();
      return loadOpenTimes({
        ...search,
        end: new Date(start.getTime() + OPEN_TIME_DAYS * DAY_IN_MILLISECONDS),
        start,
      });
    },
    [loadOpenTimes],
  );

  const bookAppointment = useCallback(
    async (booking: Booking) => sendBooking({ ...booking, accountPatient }),
    [accountPatient, sendBooking],
  );

  const findBookedAppointment = useCallback(
    async (search: BookedAppointmentSearch) =>
      searchBookedAppointment({ ...search, accountPatient }),
    [accountPatient, searchBookedAppointment],
  );

  const value = useMemo(
    () => ({
      bookAppointment,
      bookingDirectoryState,
      findBookedAppointment,
      findOpenTimes,
      listBookingDirectory,
      openTimesState,
    }),
    [
      bookAppointment,
      bookingDirectoryState,
      findBookedAppointment,
      findOpenTimes,
      listBookingDirectory,
      openTimesState,
    ],
  );

  return (
    <BookingContext.Provider value={value}>{children}</BookingContext.Provider>
  );
};
