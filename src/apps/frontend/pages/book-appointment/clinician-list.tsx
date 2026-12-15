import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { DetailRow } from "../../components";
import { joinDetails } from "../../utilities";
import {
  NO_ONLINE_BOOKING_MESSAGE,
  type BookableClinician,
} from "./bookable-clinician";

interface ClinicianListProperties {
  clinicians: BookableClinician[];
  onChooseClinician: (
    clinician: BookableClinician,
    dialogOpener: HTMLButtonElement,
  ) => void;
}

const VISIT_SEPARATOR = ", ";

const ClinicianList: FC<ClinicianListProperties> = ({
  clinicians,
  onChooseClinician,
}) =>
  clinicians.length === 0 ? (
    <ParagraphSmall
      margin="0"
      color="contentSecondary"
      data-testid="booking-no-clinicians"
    >
      {NO_ONLINE_BOOKING_MESSAGE}
    </ParagraphSmall>
  ) : (
    <Block as="ul" margin="0" padding="0" data-testid="booking-clinicians">
      {clinicians.map((clinician) => (
        <Block
          as="li"
          display="block"
          key={clinician.identifier}
          data-testid="booking-clinician"
        >
          <DetailRow
            title={clinician.name}
            details={
              <ParagraphSmall margin="0" color="contentSecondary">
                {joinDetails(
                  clinician.clinic,
                  clinician.visits
                    .map(({ name }) => name)
                    .join(VISIT_SEPARATOR),
                )}
              </ParagraphSmall>
            }
          >
            <Button
              kind={KIND.primary}
              size={SIZE.compact}
              aria-label={`Choose a visit with ${clinician.name}`}
              onClick={(event) =>
                onChooseClinician(clinician, event.currentTarget)
              }
              data-testid="booking-choose-visit"
            >
              Choose a visit
            </Button>
          </DetailRow>
        </Block>
      ))}
    </Block>
  );

export default ClinicianList;
