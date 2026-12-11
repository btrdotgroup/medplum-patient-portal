import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/jetbrains-mono/latin-500.css";

import { styled, ThemeProvider } from "baseui";
import type { FC } from "react";

import { configuration } from "../../configuration";
import { BrandName } from "./brand-mark";
import DeveloperSection from "./developer-section";
import HeroSection from "./hero-section";
import LandingHeader from "./landing-header";
import { DemoPatientSection, PageTourSection } from "./landing-sections";
import {
  Brand,
  corners,
  focusRing,
  LandingRoot,
  padding,
  PageWidth,
} from "./landing-styles";
import { color, landingTheme, size, text } from "./landing-theme";
import useScrollToAddressSection from "./section-address.hook";

const SkipLink = styled("a", {
  position: "absolute",
  left: "16px",
  top: size.skipHidden,
  zIndex: 100,
  backgroundColor: color.ink,
  color: color.white,
  ...padding("10px", "16px"),
  ...corners(size.radius),
  ":focus": { top: "12px" },
  ...focusRing(),
});

const DemoBar = styled("p", {
  backgroundColor: color.ink,
  color: color.white,
  textAlign: "center",
  ...text.smaller,
  ...padding(size.noticePadding, "16px"),
  marginTop: 0,
  marginBottom: 0,
});

const DemoBarStrong = styled("b", { fontWeight: 600 });

const Footer = styled("footer", {
  borderTop: `${size.hairline} solid ${color.gray200}`,
  paddingTop: "32px",
  paddingBottom: "96px",
});

const FooterRow = styled("div", {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "24px",
  flexWrap: "wrap",
});

const FooterNotice = styled("p", {
  ...text.small,
  textWrap: "pretty",
  color: color.secondary,
  marginTop: 0,
  marginBottom: 0,
});

const LandingFooter: FC<{ hasDemoPatients: boolean }> = ({
  hasDemoPatients,
}) => (
  <Footer>
    <PageWidth>
      <FooterRow>
        <Brand $as="span" $isSmall>
          <BrandName />
        </Brand>
        {hasDemoPatients && (
          <FooterNotice data-testid="landing-footer-notice">
            Prototype · all data shown is synthetic. Not a medical service. For
            a medical emergency, call 911.
          </FooterNotice>
        )}
      </FooterRow>
    </PageWidth>
  </Footer>
);

const Landing: FC = () => {
  useScrollToAddressSection();
  const { demoPatients, isSignUpEnabled } = configuration;
  const hasDemoPatients = demoPatients.length > 0;
  return (
    <ThemeProvider theme={landingTheme}>
      <LandingRoot data-testid="landing">
        <SkipLink href="#main">Skip to content</SkipLink>
        {hasDemoPatients && (
          <DemoBar data-testid="landing-synthetic-data-notice">
            <DemoBarStrong>Prototype</DemoBarStrong> · Synthetic data
          </DemoBar>
        )}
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
      </LandingRoot>
    </ThemeProvider>
  );
};

export default Landing;
