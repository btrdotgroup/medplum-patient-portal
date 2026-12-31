import { Block } from "baseui/block";
import { Button, SIZE } from "baseui/button";
import { HeadingMedium } from "baseui/typography";
import type { FC, Ref } from "react";

import { RouterLink } from "../../components";
import routes from "../../constants/routes";
import { useBookingAccessContext } from "../../contexts";
import { usePageTitle, useRecordOwner } from "../../hooks";

interface HomeTitleProperties {
  greeting: string;
  headingReference: Ref<HTMLHeadingElement>;
}

const HomeTitle: FC<HomeTitleProperties> = ({ greeting, headingReference }) => {
  const { isAccountRecord } = useRecordOwner();
  const { isBookingAllowed } = useBookingAccessContext();
  usePageTitle("Home");

  return (
    <Block
      display="flex"
      flexWrap
      alignItems="center"
      justifyContent="space-between"
      gridGap="scale600"
      marginBottom="scale900"
    >
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        margin="0"
        data-testid="home-greeting"
      >
        {greeting}
      </HeadingMedium>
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

export default HomeTitle;
