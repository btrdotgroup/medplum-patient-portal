import type { Appointment } from "@medplum/fhirtypes";
import { createContext, useContext } from "react";

import type {
  AsynchronousResultState,
  Booking,
  BookedAppointmentSearch,
  BookingDirectory,
  Nullable,
  OpenTimes,
  OpenTimeSearch,
} from "../types";

type BookingAccessContextType = {
  isBookingAllowed: boolean;
};

type BookingContextType = {
  bookAppointment: (booking: Booking) => Promise<Nullable<Appointment>>;
  bookingDirectoryState: AsynchronousResultState<BookingDirectory>;
  findBookedAppointment: (
    search: BookedAppointmentSearch,
  ) => Promise<Nullable<Appointment>>;
  findOpenTimes: (search: OpenTimeSearch) => Promise<Nullable<OpenTimes>>;
  listBookingDirectory: () => Promise<Nullable<BookingDirectory>>;
  openTimesState: AsynchronousResultState<OpenTimes>;
};

export const BookingAccessContext =
  createContext<Nullable<BookingAccessContextType>>(null);

export const useBookingAccessContext = (): BookingAccessContextType => {
  const bookingAccessContext = useContext(BookingAccessContext);
  if (!bookingAccessContext) {
    throw new Error(
      "useBookingAccessContext must be used inside BookingAccessProvider",
    );
  }
  return bookingAccessContext;
};

export const BookingContext = createContext<Nullable<BookingContextType>>(null);

export const useBookingContext = (): BookingContextType => {
  const bookingContext = useContext(BookingContext);
  if (!bookingContext) {
    throw new Error("useBookingContext must be used inside BookingProvider");
  }
  return bookingContext;
};
