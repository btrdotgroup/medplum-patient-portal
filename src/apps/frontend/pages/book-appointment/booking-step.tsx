import type { Appointment } from "@medplum/fhirtypes";
import type { FC } from "react";

import { useRecordOwner } from "../../hooks";
import { formatRecordDateTime, omitRepeatedDetail } from "../../utilities";
import type { BookableClinician } from "./bookable-clinician";
import BookingConfirmation from "./booking-confirmation";
import type useBookingDialog from "./booking-dialog.hook";
import BookingReviewStep, {
  type BookingReviewLine,
} from "./booking-review-step";
import { describeVisitLength } from "./open-time";
import VisitDetailsStep from "./visit-details-step";

interface BookingStepProperties {
  booking: ReturnType<typeof useBookingDialog>;
  clinician: BookableClinician;
  onClose: () => void;
}

const describeBookedVisit = (
  booking: BookingStepProperties["booking"],
  clinician: BookableClinician,
  bookedAppointment: Appointment,
): string => {
  const length = describeVisitLength(bookedAppointment);
  const when = formatRecordDateTime(bookedAppointment.start);
  const lengthDetail = length ? `, for ${length}` : "";
  return `${booking.visit.name} with ${clinician.name}, ${when}${lengthDetail}.`;
};

const listReviewLines = (
  booking: BookingStepProperties["booking"],
  clinician: BookableClinician,
  patientName: string,
): BookingReviewLine[] => {
  const appointment = booking.openTime?.appointment;
  return [
    { title: "Patient", value: patientName },
    { title: "Visit", value: booking.visit.name },
    { title: "When", value: formatRecordDateTime(appointment?.start) },
    {
      title: "Length",
      value: appointment ? describeVisitLength(appointment) : "",
    },
    { title: "Provider", value: clinician.name },
    { title: "Clinic", value: clinician.clinic },
    {
      title: "Location",
      value: omitRepeatedDetail(booking.visit.address, clinician.clinic),
    },
  ].filter(({ value }) => value);
};

const BookingStep: FC<BookingStepProperties> = ({
  booking,
  clinician,
  onClose,
}) => {
  const { accountOwner } = useRecordOwner();

  if (booking.bookedAppointment) {
    return (
      <BookingConfirmation
        description={describeBookedVisit(
          booking,
          clinician,
          booking.bookedAppointment,
        )}
        onClose={onClose}
      />
    );
  }
  if (booking.step === "review") {
    return (
      <BookingReviewStep
        bookingError={booking.bookingError}
        isBooking={booking.isBooking}
        lines={listReviewLines(booking, clinician, accountOwner.fullName)}
        onBack={booking.returnToDetails}
        onConfirm={() => void booking.confirmBooking()}
      />
    );
  }
  return (
    <VisitDetailsStep
      clinician={clinician}
      hasOpenTimesFailed={booking.hasOpenTimesFailed}
      onCancel={onClose}
      onChooseOpenTime={booking.chooseOpenTime}
      onChooseVisit={booking.chooseVisit}
      onContinue={booking.reviewBooking}
      onRetryOpenTimes={() =>
        void Promise.allSettled([booking.loadOpenTimes()])
      }
      openTimeDays={booking.openTimeDays}
      openTimeIdentifier={booking.openTimeIdentifier}
      timeError={booking.timeError}
      timeInputReference={booking.timeInputReference}
      visit={booking.visit}
    />
  );
};

export default BookingStep;
