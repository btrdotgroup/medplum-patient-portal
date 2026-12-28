import { Block } from "baseui/block";
import { StyledDivider } from "baseui/divider";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useFamilyCareContext } from "../../contexts";
import { useHeadingFocus, usePageTitle, useRecordOwner } from "../../hooks";
import AccessRules from "./access-rules";
import AccountOwnerCard from "./account-owner-card";
import FamilyCareRequestControls from "./family-care-request-controls";
import { UNNAMED_PERSON } from "./family-member-summary";
import FamilyMembersSection from "./family-members-section";

const TITLE = "People & access";

const PeopleAndAccess: FC = () => {
  const headingReference = useHeadingFocus();
  usePageTitle(TITLE);
  const { accountOwner } = useRecordOwner();
  const { isRequestAllowed } = useFamilyCareContext();

  return (
    <Block data-testid="people-and-access">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="people-and-access-account-owner"
      >
        {accountOwner.fullName
          ? `Your account · ${accountOwner.fullName}`
          : "Your account"}
      </ParagraphSmall>
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        marginTop="0"
        marginBottom="scale300"
        data-testid="people-and-access-title"
      >
        {TITLE}
      </HeadingMedium>
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale900"
        color="contentSecondary"
        data-testid="people-and-access-description"
      >
        The account owner, the patient, and the people helping with care are
        kept separate.
      </ParagraphSmall>
      <AccountOwnerCard fullName={accountOwner.fullName || UNNAMED_PERSON} />
      <Block as={StyledDivider} margin="0" />
      {isRequestAllowed ? <FamilyCareRequestControls /> : null}
      <FamilyMembersSection />
      <AccessRules />
    </Block>
  );
};

export default PeopleAndAccess;
