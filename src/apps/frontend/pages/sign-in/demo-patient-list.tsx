import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { LabelSmall } from "baseui/typography";
import { useId, type FC } from "react";

import type { DemoPatient } from "../../types";
import DemoPatientRow from "./demo-patient-row";
import type { DemoSignInState } from "./sign-in.hook";

interface DemoPatientListProperties {
  demoPatients: DemoPatient[];
  demoSignIn: DemoSignInState;
}

const DemoPatientList: FC<DemoPatientListProperties> = ({
  demoPatients,
  demoSignIn: {
    chosenPatient,
    isSignInLoading,
    signInAsDemoPatient,
    signInError,
    signingInPatient,
  },
}) => {
  const headingIdentifier = useId();

  return (
    <Block
      as="section"
      aria-labelledby={headingIdentifier}
      display="flex"
      flexDirection="column"
      gridGap="scale300"
      minHeight="0"
      data-testid="sign-in-demo-patients"
    >
      <LabelSmall
        as="h2"
        id={headingIdentifier}
        margin="0"
        data-testid="sign-in-demo-patients-heading"
      >
        Or sign in as a demo patient
      </LabelSmall>
      {signInError && chosenPatient && (
        <Block role="alert" data-testid="demo-patient-sign-in-error">
          <Banner
            kind={BANNER_KIND.negative}
            overrides={{
              Root: { props: { "aria-label": "Demo sign-in error" } },
            }}
          >
            Could not sign in as {chosenPatient.name}. {signInError}
          </Banner>
        </Block>
      )}
      <Block
        as="ul"
        role="list"
        margin="0"
        padding="0"
        minHeight="scale3200"
        maxHeight="scale4800"
        overflow="auto"
      >
        {demoPatients.map((patient) => (
          <DemoPatientRow
            key={patient.email}
            patient={patient}
            isSigningIn={signingInPatient === patient}
            isSignInLoading={isSignInLoading}
            onChoose={(patient) => void signInAsDemoPatient(patient)}
          />
        ))}
      </Block>
    </Block>
  );
};

export default DemoPatientList;
