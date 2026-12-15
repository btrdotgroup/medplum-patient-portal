import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useBookingAccessContext } from "../../contexts";
import { useRecordOwner } from "../../hooks";
import { NO_ONLINE_BOOKING_MESSAGE } from "./bookable-clinician";
import CliniciansSection from "./clinicians-section";

const BookAppointment: FC = () => {
  const { isAccountRecord, recordOwner } = useRecordOwner();
  const { isBookingAllowed } = useBookingAccessContext();

  return (
    <Block data-testid="book-appointment">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="book-appointment-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <HeadingMedium
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="book-appointment-title"
      >
        Book an appointment
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
      >
        Clinicians who take bookings online, at clinics that allow it.
      </ParagraphSmall>
      {!isBookingAllowed ? (
        <ParagraphSmall margin="0" data-testid="booking-unavailable">
          {NO_ONLINE_BOOKING_MESSAGE}
        </ParagraphSmall>
      ) : isAccountRecord ? (
        <CliniciansSection />
      ) : (
        <ParagraphSmall margin="0" data-testid="booking-own-record-only">
          Booking is for your own record. Choose your own record in the header
          to book a visit.
        </ParagraphSmall>
      )}
    </Block>
  );
};

export default BookAppointment;
