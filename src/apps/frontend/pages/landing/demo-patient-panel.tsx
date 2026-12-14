import { Block } from "baseui/block";
import { Button } from "baseui/button";
import { Card } from "baseui/card";
import { KIND as TAG_KIND, SIZE as TAG_SIZE, Tag } from "baseui/tag";
import type { FC } from "react";

import type { DemoPatient } from "../../types";
import DemoCredential from "./demo-credential";
import DemoPatientNetwork from "./demo-patient-network";
import useDemoSignIn from "./demo-sign-in.hook";
import LandingIcon from "./landing-icon";
import { PlainList, PlainListItem } from "./landing-parts";
import SourceBadge from "./source-badge";
import useWideLayout from "./wide-layout.hook";

interface DemoPatientPanelProperties {
  patient: DemoPatient;
  isPasswordShared: boolean;
}

const DemoPatientSignIn: FC<{ patient: DemoPatient }> = ({ patient }) => {
  const { isSignInLoading, signInAsDemoPatient, signInError } = useDemoSignIn();
  const [firstName] = patient.name.split(" ");
  const signInLabel = `Sign in as ${firstName}`;
  return (
    <>
      <Button
        type="button"
        onClick={() => void signInAsDemoPatient(patient)}
        aria-disabled={isSignInLoading}
        aria-busy={isSignInLoading}
        aria-label={signInLabel}
        isLoading={isSignInLoading}
        widthType="fill"
        endEnhancer={<LandingIcon name="arrow" size={18} />}
        data-testid="demo-patient-sign-in"
      >
        {signInLabel}
      </Button>
      {signInError && (
        <Block
          as="p"
          font="landingSmall"
          color="contentNegative"
          margin="0"
          role="alert"
          data-testid="demo-patient-sign-in-error"
        >
          {signInError}
        </Block>
      )}
    </>
  );
};

const PatientSources: FC<{ sources: string[] }> = ({ sources }) => (
  <PlainList
    display="flex"
    flexWrap
    justifyContent="center"
    gridGap="landingSpace8"
    margin="0"
    padding="0"
    data-testid="demo-patient-sources"
  >
    {sources.map((source) => (
      <PlainListItem key={source}>
        <SourceBadge source={source} />
      </PlainListItem>
    ))}
  </PlainList>
);

const PatientSummary: FC<{ patient: DemoPatient }> = ({ patient }) => {
  const hasRoomForSourceNames = useWideLayout("small");
  return (
    <Block
      display="grid"
      justifyItems="center"
      gridGap="landingSpace12"
      paddingTop="landingSpace8"
    >
      <Block width="100%" maxWidth="landingNetwork">
        <DemoPatientNetwork
          patient={patient}
          hasSourceNames={hasRoomForSourceNames}
        />
      </Block>
      {!hasRoomForSourceNames && <PatientSources sources={patient.sources} />}
      <Tag
        closeable={false}
        kind={TAG_KIND.neutral}
        size={TAG_SIZE.small}
        contentMaxWidth={null}
      >
        {patient.journey}
      </Tag>
      <Block as="h3" font="landingPatientHeading" margin="0">
        {patient.name}
      </Block>
      <Block
        as="p"
        font="landingPatientRecord"
        color="contentSecondary"
        maxWidth="landingRecordWidth"
        margin="0"
      >
        {patient.record}
      </Block>
    </Block>
  );
};

const DemoPatientPanel: FC<DemoPatientPanelProperties> = ({
  isPasswordShared,
  patient,
}) => (
  <Block data-testid="demo-patient-panel">
    <Card>
      <Block display="grid" gridGap="landingSpace18">
        <PatientSummary patient={patient} />
        <Block
          as="dl"
          display="grid"
          gridTemplateColumns={["minmax(0, 1fr)", "repeat(2, minmax(0, 1fr))"]}
          gridGap="landingSpace8"
          margin="0"
          data-testid="demo-patient-credentials"
        >
          <DemoCredential
            label="Email"
            value={patient.email}
            patientName={patient.name}
            testIdentifier="demo-patient-email"
          />
          <DemoCredential
            label="Password"
            value={patient.password}
            patientName={patient.name}
            testIdentifier="demo-patient-password"
          />
        </Block>
        <DemoPatientSignIn patient={patient} />
        <Block
          as="p"
          display="grid"
          gridTemplateColumns="max-content minmax(0, 1fr)"
          gridColumnGap="landingSpace8"
          font="landingSmaller"
          color="contentSecondary"
          margin="0"
        >
          <LandingIcon name="users" size={16} />
          <span>
            {isPasswordShared && "Every demo patient uses the same password. "}
            Everyone signed in as the same patient shares that account, and can
            see the others from the past hour.
          </span>
        </Block>
      </Block>
    </Card>
  </Block>
);

export default DemoPatientPanel;
