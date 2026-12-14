import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import { ThemeProvider } from "baseui";
import { Block } from "baseui/block";
import type { FC } from "react";

import { configuration } from "../../configuration";
import { BrandName } from "./brand-mark";
import BuiltByBetter from "./built-by-better";
import DeveloperSection from "./developer-section";
import HeroSection from "./hero-section";
import LandingHeader from "./landing-header";
import { PageWidth } from "./landing-parts";
import { DemoPatientSection, PageTourSection } from "./landing-sections";
import { landingTheme } from "./landing-theme";
import useScrollToAddressSection from "./section-address.hook";

const DemoBar: FC = () => (
  <Block
    as="p"
    margin="0"
    paddingTop="landingSpace8"
    paddingBottom="landingSpace8"
    backgroundColor="contentPrimary"
    color="contentInversePrimary"
    font="landingSmaller"
    display="flex"
    justifyContent="center"
    data-testid="landing-synthetic-data-notice"
  >
    <Block as="b" font="landingSmallerStrong">
      Prototype
    </Block>
    &nbsp;· Synthetic data
  </Block>
);

const LandingFooter: FC<{ hasDemoPatients: boolean }> = ({
  hasDemoPatients,
}) => (
  <Block
    as="footer"
    paddingTop="landingSpace40"
    paddingBottom="landingSpace40"
    backgroundColor="backgroundPrimary"
  >
    <PageWidth>
      <Block
        display="flex"
        flexWrap
        alignItems="center"
        justifyContent="space-between"
        gridGap="landingSpace16"
      >
        <Block display="flex" flexDirection="column" gridGap="landingSpace8">
          <BrandName isSmall />
          <BuiltByBetter />
        </Block>
        {hasDemoPatients && (
          <Block
            as="p"
            font="landingSmaller"
            color="contentSecondary"
            margin="0"
            data-testid="landing-footer-notice"
          >
            Prototype · all data shown is synthetic. Not a medical service. For
            a medical emergency, call 911.
          </Block>
        )}
      </Block>
    </PageWidth>
  </Block>
);

const Landing: FC = () => {
  useScrollToAddressSection();
  const { demoPatients, isSignUpEnabled } = configuration;
  const hasDemoPatients = demoPatients.length > 0;
  return (
    <ThemeProvider theme={landingTheme}>
      <Block
        backgroundColor="backgroundPrimary"
        color="contentPrimary"
        font="landingBody"
        data-testid="landing"
      >
        {hasDemoPatients && <DemoBar />}
        <LandingHeader hasDemoPatients={hasDemoPatients} />
        <main id="main">
          <HeroSection
            hasDemoPatients={hasDemoPatients}
            isSignUpEnabled={isSignUpEnabled}
          />
          <PageTourSection />
          {hasDemoPatients && (
            <DemoPatientSection demoPatients={demoPatients} />
          )}
          <DeveloperSection />
        </main>
        <LandingFooter hasDemoPatients={hasDemoPatients} />
      </Block>
    </ThemeProvider>
  );
};

export default Landing;
