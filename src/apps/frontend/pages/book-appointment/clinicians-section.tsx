import { Block } from "baseui/block";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RetryNotice } from "../../components";
import useBookableClinicians from "./bookable-clinicians.hook";
import BookingDialog from "./booking-dialog";
import ClinicianList from "./clinician-list";

const ERROR_MESSAGE = "Could not load the clinicians who take bookings.";

type CliniciansContentProperties = Pick<
  ReturnType<typeof useBookableClinicians>,
  | "chooseClinician"
  | "clinicians"
  | "hasAnswer"
  | "hasFailed"
  | "hasFailedAgain"
  | "isRetrying"
  | "retry"
>;

const CliniciansContent: FC<CliniciansContentProperties> = ({
  chooseClinician,
  clinicians,
  hasAnswer,
  hasFailed,
  hasFailedAgain,
  isRetrying,
  retry,
}) => (
  <>
    <RetryNotice
      hasFailedAgain={hasFailedAgain}
      isRetrying={isRetrying}
      label="Clinicians error"
      message={hasFailed ? ERROR_MESSAGE : null}
      retry={retry}
      retryTestIdentifier="booking-clinicians-retry"
      testIdentifier="booking-clinicians-error"
    />
    {hasAnswer ? (
      <ClinicianList
        clinicians={clinicians}
        onChooseClinician={chooseClinician}
      />
    ) : hasFailed ? null : (
      <ParagraphSmall
        margin="0"
        color="contentSecondary"
        data-testid="booking-clinicians-loading"
      >
        Loading…
      </ParagraphSmall>
    )}
  </>
);

const CliniciansSection: FC = () => {
  const { chosenClinician, closeDialog, listHeadingReference, ...content } =
    useBookableClinicians();

  return (
    <Block as="section" aria-labelledby="booking-clinicians-heading">
      <HeadingSmall
        ref={listHeadingReference}
        id="booking-clinicians-heading"
        data-testid="booking-clinicians-heading"
        tabIndex={-1}
        as="h2"
        marginTop="0"
        marginBottom="scale600"
      >
        Clinicians
      </HeadingSmall>
      <CliniciansContent {...content} />
      {chosenClinician ? (
        <BookingDialog
          key={chosenClinician.identifier}
          clinician={chosenClinician}
          onClose={closeDialog}
        />
      ) : null}
    </Block>
  );
};

export default CliniciansSection;
