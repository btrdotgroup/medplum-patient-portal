import { Block } from "baseui/block";
import { Card } from "baseui/card";
import { HeadingXSmall } from "baseui/typography";
import type { FC } from "react";

import { useHeadingFocus, useSessionEndFocus } from "../../hooks";
import type { DemoPatient } from "../../types";
import BackToFirstPage from "./back-to-first-page";
import DemoPatientList from "./demo-patient-list";
import InactivitySignOutNotice from "./inactivity-sign-out-notice";
import SignInBrand from "./sign-in-brand";
import SignInForm from "./sign-in-form";
import useSignIn from "./sign-in.hook";

interface SignInColumnProperties {
  demoPatients: DemoPatient[];
}

const SignInColumn: FC<SignInColumnProperties> = ({ demoPatients }) => {
  const { demoSignIn, signInForm } = useSignIn();
  const headingReference = useHeadingFocus();
  useSessionEndFocus(headingReference);
  return (
    <Block
      as="main"
      display="flex"
      flexDirection="column"
      gridGap="scale300"
      padding="scale800"
      overflow="auto"
      data-testid="sign-in-main"
    >
      <Block alignSelf="flex-start">
        <BackToFirstPage />
      </Block>
      <Block
        width="100%"
        maxWidth="22rem"
        alignSelf="center"
        marginTop="auto"
        marginBottom="auto"
        minHeight="0"
        display="flex"
        flexDirection="column"
        gridGap="scale500"
      >
        <SignInBrand />
        <Block flex="none">
          <Card>
            <Block display="flex" justifyContent="center">
              <HeadingXSmall
                ref={headingReference}
                tabIndex={-1}
                as="h1"
                marginTop="0"
                marginBottom="scale500"
                data-testid="sign-in-heading"
              >
                Sign in to Patient portal
              </HeadingXSmall>
            </Block>
            <InactivitySignOutNotice />
            <SignInForm signInForm={signInForm} />
          </Card>
        </Block>
        {demoPatients.length > 0 && (
          <DemoPatientList
            demoPatients={demoPatients}
            demoSignIn={demoSignIn}
          />
        )}
      </Block>
    </Block>
  );
};

export default SignInColumn;
