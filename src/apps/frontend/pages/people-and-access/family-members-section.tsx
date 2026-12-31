import { Block } from "baseui/block";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RetryNotice } from "../../components";
import FamilyMemberList from "./family-member-list";
import useFamilyMembers from "./family-members.hook";
import useOpenRecord from "./open-record.hook";

const ERROR_MESSAGE = "Could not load the records this account can open.";

type FamilyMembersContentProperties = Omit<
  ReturnType<typeof useFamilyMembers>,
  "familyMembersHeadingReference"
>;

const FamilyMembersContent: FC<FamilyMembersContentProperties> = ({
  familyMembers,
  hasAccessFailed,
  hasAnswers,
  hasFailedAgain,
  isRequestAllowed,
  isRetrying,
  requests,
  retryAccess,
}) => {
  const { openRecord, openRecordIdentifier } = useOpenRecord();

  return (
    <>
      <RetryNotice
        hasFailedAgain={hasFailedAgain}
        isRetrying={isRetrying}
        label="Family members error"
        message={hasAccessFailed ? ERROR_MESSAGE : null}
        retry={retryAccess}
        retryTestIdentifier="family-members-retry"
        testIdentifier="family-members-error"
      />
      {hasAnswers ? (
        <FamilyMemberList
          familyMembers={familyMembers}
          isRequestAllowed={isRequestAllowed}
          onOpenRecord={openRecord}
          openRecordIdentifier={openRecordIdentifier}
          requests={requests}
        />
      ) : hasAccessFailed ? null : (
        <ParagraphSmall
          margin="0"
          color="contentSecondary"
          data-testid="family-members-loading"
        >
          Loading…
        </ParagraphSmall>
      )}
    </>
  );
};

const FamilyMembersSection: FC = () => {
  const { familyMembersHeadingReference, ...content } = useFamilyMembers();

  return (
    <Block
      as="section"
      aria-labelledby="family-members-heading"
      marginTop="scale1000"
    >
      <HeadingSmall
        ref={familyMembersHeadingReference}
        tabIndex={-1}
        as="h2"
        id="family-members-heading"
        data-testid="family-members-heading"
        marginTop="0"
        marginBottom="scale600"
      >
        Family members
      </HeadingSmall>
      <FamilyMembersContent {...content} />
    </Block>
  );
};

export default FamilyMembersSection;
