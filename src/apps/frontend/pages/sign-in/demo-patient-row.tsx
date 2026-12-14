import { Avatar } from "baseui/avatar";
import { Block } from "baseui/block";
import { ARTWORK_SIZES, ListItem, SHAPE as LIST_SHAPE } from "baseui/list";
import { Spinner } from "baseui/spinner";
import { LabelXSmall, ParagraphXSmall } from "baseui/typography";
import type { FC } from "react";

import type { DemoPatient } from "../../types";

interface DemoPatientRowProperties {
  patient: DemoPatient;
  isSigningIn: boolean;
  isSignInLoading: boolean;
  onChoose: (patient: DemoPatient) => void;
}

const DemoPatientRow: FC<DemoPatientRowProperties> = ({
  isSignInLoading,
  isSigningIn,
  onChoose,
  patient,
}) => (
  <Block as="li">
    <ListItem
      shape={LIST_SHAPE.ROUND}
      sublist
      artworkSize={ARTWORK_SIZES.MEDIUM}
      artwork={() => (
        <Avatar
          name={patient.name}
          size="scale900"
          overrides={{ Root: { props: { "aria-hidden": "true" } } }}
        />
      )}
      endEnhancer={
        isSigningIn
          ? () => (
              <Spinner
                $size="scale600"
                data-testid="demo-patient-sign-in-spinner"
              />
            )
          : undefined
      }
      aria-label={`Sign in as ${patient.name} ${patient.email}`}
      onClick={() => onChoose(patient)}
      overrides={{
        Root: {
          props: {
            type: "button",
            "aria-disabled": isSignInLoading,
            "aria-busy": isSigningIn,
            "data-testid": "demo-patient-sign-in",
          },
        },
      }}
    >
      <Block paddingTop="scale300" paddingBottom="scale300" minWidth="0">
        <LabelXSmall as="span" display="block">
          {patient.name}
        </LabelXSmall>{" "}
        <ParagraphXSmall
          as="span"
          display="block"
          margin="0"
          color="contentSecondary"
        >
          {patient.email}
        </ParagraphXSmall>
      </Block>
    </ListItem>
  </Block>
);

export default DemoPatientRow;
