import { styled } from "baseui";
import { Button } from "baseui/button";
import type { FC } from "react";

import type { DemoPatient } from "../../types";
import DemoCredential from "./demo-credential";
import DemoPatientNetwork from "./demo-patient-network";
import useDemoSignIn from "./demo-sign-in.hook";
import LandingIcon from "./landing-icon";
import { FADE } from "./landing-motion";
import { corners, landingButton, padding } from "./landing-styles";
import { color, media, motion, size, text } from "./landing-theme";

interface DemoPatientPanelProperties {
  patient: DemoPatient;
  index: number;
  isPasswordShared: boolean;
}

const Panel = styled("div", {
  backgroundColor: color.white,
  border: `${size.hairline} solid ${color.gray200}`,
  ...corners(size.frameRadius),
  ...padding("28px", "28px"),
  display: "flex",
  flexDirection: "column",
  gap: "18px",
  [media.phone]: padding("20px", "20px"),
});

const PanelTop = styled("div", {
  flex: 1,
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  justifyItems: "center",
  textAlign: "center",
  alignContent: "center",
  gap: "12px",
  [media.motion]: {
    animationName: FADE,
    animationDuration: motion.fadePanel,
    animationTimingFunction: "ease",
    animationFillMode: "both",
  },
});

const PatientSummary = styled("div", {
  display: "grid",
  justifyItems: "center",
});

const Journey = styled("p", {
  display: "inline-block",
  ...text.patientTag,
  backgroundColor: color.gray100,
  ...corners("4px"),
  ...padding("3px", "8px"),
  marginTop: 0,
  marginBottom: "10px",
});

const PatientName = styled("h3", {
  ...text.patientHeading,
  letterSpacing: "-0.01em",
  textWrap: "balance",
  marginTop: 0,
  marginBottom: 0,
  color: color.ink,
});

const PatientRecord = styled("p", {
  ...text.patientRecord,
  textWrap: "pretty",
  color: color.secondary,
  marginTop: "4px",
  marginBottom: 0,
  maxWidth: size.recordWidth,
});

const Credentials = styled("dl", {
  display: "grid",
  gap: "8px",
  gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
  marginTop: 0,
  marginBottom: 0,
  [media.phone]: { gridTemplateColumns: "minmax(0, 1fr)" },
});

const SignInError = styled("p", {
  color: color.negative,
  ...text.error,
  marginTop: "12px",
  marginBottom: 0,
});

const SharedAccountNote = styled("p", {
  display: "flex",
  gap: "8px",
  alignItems: "flex-start",
  ...text.smaller,
  color: color.secondary,
  marginTop: 0,
  marginBottom: 0,
});

const NoteIcon = styled("span", {
  display: "flex",
  flex: "none",
  marginTop: "2px",
});

const DemoPatientSignIn: FC<{ patient: DemoPatient }> = ({ patient }) => {
  const { isSignInLoading, signInAsDemoPatient, signInError } = useDemoSignIn();
  const [firstName] = patient.name.split(" ");
  return (
    <>
      <Button
        type="button"
        onClick={() => void signInAsDemoPatient(patient)}
        aria-disabled={isSignInLoading}
        aria-busy={isSignInLoading}
        overrides={landingButton({ look: "primary", isFullWidth: true })}
        data-testid="demo-patient-sign-in"
      >
        Sign in as {firstName} <LandingIcon name="arrow" size={18} />
      </Button>
      {signInError && (
        <SignInError role="alert" data-testid="demo-patient-sign-in-error">
          {signInError}
        </SignInError>
      )}
    </>
  );
};

const DemoPatientPanel: FC<DemoPatientPanelProperties> = ({
  index,
  isPasswordShared,
  patient,
}) => (
  <Panel
    role="tabpanel"
    id="demo-patient-tab-panel"
    aria-labelledby={`demo-patient-tab-${index}`}
    data-testid="demo-patient-panel"
  >
    <PanelTop>
      <DemoPatientNetwork patient={patient} />
      <PatientSummary>
        <Journey>{patient.journey}</Journey>
        <PatientName>{patient.name}</PatientName>
        <PatientRecord>{patient.record}</PatientRecord>
      </PatientSummary>
    </PanelTop>
    <Credentials>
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
    </Credentials>
    <DemoPatientSignIn patient={patient} />
    <SharedAccountNote>
      <NoteIcon>
        <LandingIcon name="users" size={16} />
      </NoteIcon>{" "}
      {isPasswordShared && "Every demo patient uses the same password. "}
      Everyone signed in as the same patient shares that account, and can see
      the others from the past hour.
    </SharedAccountNote>
  </Panel>
);

export default DemoPatientPanel;
