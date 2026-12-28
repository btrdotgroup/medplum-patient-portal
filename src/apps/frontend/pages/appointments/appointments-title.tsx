import { Block } from "baseui/block";
import { Button, SIZE } from "baseui/button";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RouterLink } from "../../components";
import routes from "../../constants/routes";
import { useBookingAccessContext } from "../../contexts";
import { useHeadingFocus, usePageTitle, useRecordOwner } from "../../hooks";

const TITLE = "Appointments";

const AppointmentsTitle: FC = () => {
  const { isAccountRecord } = useRecordOwner();
  const { isBookingAllowed } = useBookingAccessContext();
  const headingReference = useHeadingFocus();
  usePageTitle(TITLE);

  return (
    <Block
      display="flex"
      flexWrap
      alignItems="flex-start"
      justifyContent="space-between"
      gridGap="scale600"
      marginBottom="scale900"
    >
      <Block>
        <HeadingMedium
          ref={headingReference}
          tabIndex={-1}
          as="h1"
          marginTop="0"
          marginBottom="scale300"
          data-testid="appointments-title"
        >
          {TITLE}
        </HeadingMedium>
        <ParagraphSmall margin="0" color="contentSecondary">
          Upcoming visits and past visits.
        </ParagraphSmall>
      </Block>
      {isAccountRecord && isBookingAllowed ? (
        <Button
          href={routes.BOOK_APPOINTMENT}
          size={SIZE.compact}
          overrides={{ BaseButton: { props: { $as: RouterLink } } }}
          data-testid="book-appointment-link"
        >
          Book appointment
        </Button>
      ) : null}
    </Block>
  );
};

export default AppointmentsTitle;
