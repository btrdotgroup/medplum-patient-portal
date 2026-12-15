import { Modal, ModalHeader } from "baseui/modal";
import { HeadingXSmall, ParagraphSmall } from "baseui/typography";
import { useEffect, type FC } from "react";

import { joinDetails } from "../../utilities";
import type { BookableClinician } from "./bookable-clinician";
import useBookingDialog, { type BookingStepName } from "./booking-dialog.hook";
import BookingStep from "./booking-step";

interface BookingDialogProperties {
  clinician: BookableClinician;
  onClose: () => void;
}

const STEP_TITLE: Record<BookingStepName, string> = {
  booked: "Visit booked",
  details: "Visit details",
  review: "Review your booking",
};

const STEP_NUMBER: Record<BookingStepName, string> = {
  booked: "",
  details: "Step 1 of 2",
  review: "Step 2 of 2",
};

const focusTitle = (title: HTMLHeadingElement | null) => title?.focus();

const BookingDialog: FC<BookingDialogProperties> = ({ clinician, onClose }) => {
  const booking = useBookingDialog(clinician);
  const { step, timeError, timeInputReference } = booking;

  useEffect(() => {
    if (step === "details" && timeError) {
      timeInputReference.current?.focus();
    }
  }, [step, timeError, timeInputReference]);

  return (
    <Modal
      isOpen
      autoFocus={false}
      returnFocus={false}
      onClose={onClose}
      closeable={!booking.isBooking}
      overrides={{
        Dialog: {
          props: {
            "aria-label": "Book a visit",
            "data-testid": "booking-dialog",
          },
        },
      }}
    >
      <ModalHeader>
        <HeadingXSmall
          key={step}
          as="h2"
          ref={focusTitle}
          tabIndex={-1}
          margin="0"
          data-testid="booking-title"
        >
          {STEP_TITLE[booking.step]}
        </HeadingXSmall>
      </ModalHeader>
      <ParagraphSmall
        marginTop="0"
        marginLeft="scale800"
        marginRight="scale800"
        color="contentSecondary"
        data-testid="booking-byline"
      >
        {joinDetails(
          STEP_NUMBER[booking.step],
          clinician.name,
          clinician.clinic,
        )}
      </ParagraphSmall>
      <BookingStep booking={booking} clinician={clinician} onClose={onClose} />
    </Modal>
  );
};

export default BookingDialog;
