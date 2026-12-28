import { Block } from "baseui/block";
import type { FC } from "react";

import { configuration } from "../../configuration";
import { usePageTitle } from "../../hooks";
import ClinicsPanel from "./clinics-panel";
import SignInColumn from "./sign-in-column";

const SignIn: FC = () => {
  const { demoPatients } = configuration;
  usePageTitle("Sign in");
  return (
    <Block
      height="100dvh"
      display="grid"
      gridTemplateColumns={[
        "minmax(0, 1fr)",
        "minmax(0, 1fr)",
        "minmax(0, 1fr)",
        "minmax(0, 1fr) minmax(0, 1fr)",
      ]}
      gridTemplateRows="minmax(0, 1fr)"
    >
      <SignInColumn demoPatients={demoPatients} />
      <ClinicsPanel hasDemoPatients={demoPatients.length > 0} />
    </Block>
  );
};

export default SignIn;
