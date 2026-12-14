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
import SkipToContent from "./skip-to-content";

const LandingFooter: FC = () => (
  <Block
    as="footer"
    paddingTop="landingSpace40"
    paddingBottom="landingSpace40"
    backgroundColor="backgroundPrimary"
  >
    <PageWidth>
      <Block
        display="flex"
        flexDirection="column"
        alignItems="flex-start"
        gridGap="landingSpace8"
        data-testid="landing-footer-brand"
      >
        <BrandName isSmall />
        <BuiltByBetter />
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
        <SkipToContent />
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
        <LandingFooter />
      </Block>
    </ThemeProvider>
  );
};

export default Landing;
