import { styled, withStyle } from "baseui";
import { Button } from "baseui/button";
import type { FC } from "react";

import routes from "../../constants/routes";
import HeroDiagram from "./hero-diagram";
import LandingIcon from "./landing-icon";
import { color, media, size, text } from "./landing-theme";
import { Eyebrow, landingButton, PageWidth, PlainList } from "./landing-styles";

interface HeroSectionProperties {
  hasDemoPatients: boolean;
  isSignUpEnabled: boolean;
}

const HeroBand = styled("section", {
  paddingTop: size.heroTop,
  paddingBottom: size.heroBottom,
  borderBottom: `${size.hairline} solid ${color.gray200}`,
  [media.tablet]: {
    paddingTop: size.heroTopTablet,
    paddingBottom: size.heroBottomTablet,
  },
});

const HeroGrid = styled("div", {
  display: "grid",
  gridTemplateColumns: "minmax(0, 0.9fr) minmax(0, 1.1fr)",
  gap: "56px",
  alignItems: "center",
  [media.wide]: { gridTemplateColumns: "minmax(0, 1fr)", gap: "48px" },
});

const HeroHeading = styled("h1", {
  ...text.display,
  letterSpacing: "-0.035em",
  maxWidth: size.displayWidth,
  textWrap: "balance",
  marginTop: 0,
  marginBottom: 0,
  color: color.ink,
});

const Lede = styled("p", {
  ...text.lede,
  textWrap: "pretty",
  maxWidth: size.ledeWidth,
  marginTop: "22px",
  marginBottom: 0,
  [media.phone]: text.ledeSmall,
});

const Actions = styled("div", {
  display: "flex",
  flexWrap: "wrap",
  gap: "12px",
  marginTop: "32px",
});

const Audiences = withStyle(PlainList, {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px 20px",
  marginTop: "28px",
  ...text.small,
  color: color.secondary,
});

const Audience = styled("li", {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
});

const HeroActions: FC<HeroSectionProperties> = ({
  hasDemoPatients,
  isSignUpEnabled,
}) => (
  <Actions>
    {hasDemoPatients && (
      <Button
        href="#demo"
        overrides={landingButton({ look: "primary", isFlexibleOnPhones: true })}
        data-testid="try-demo-patient"
      >
        Try a demo patient <LandingIcon name="arrow" size={18} />
      </Button>
    )}
    {isSignUpEnabled && (
      <Button
        href={routes.SIGN_UP}
        overrides={landingButton({
          look: "secondary",
          isFlexibleOnPhones: true,
          isRouterLink: true,
        })}
        data-testid="landing-create-account"
      >
        Create account
      </Button>
    )}
    <Button
      href={routes.SIGN_IN}
      overrides={landingButton({
        look: "secondary",
        isFlexibleOnPhones: true,
        isRouterLink: true,
      })}
      data-testid="landing-sign-in"
    >
      Sign in
    </Button>
  </Actions>
);

const HeroSection: FC<HeroSectionProperties> = ({
  hasDemoPatients,
  isSignUpEnabled,
}) => (
  <HeroBand id="top" aria-labelledby="top-heading">
    <PageWidth>
      <HeroGrid>
        <div>
          <Eyebrow>Patient portal · open source</Eyebrow>
          <HeroHeading id="top-heading">Your health, connected</HeroHeading>
          <Lede>
            One account for the records of every clinic and hospital you visit.
            Each record shows where it came from.
          </Lede>
          <HeroActions
            hasDemoPatients={hasDemoPatients}
            isSignUpEnabled={isSignUpEnabled}
          />
          <Audiences>
            <Audience data-testid="landing-audience-patients">
              <LandingIcon name="user" size={18} /> For patients
            </Audience>
            <Audience data-testid="landing-audience-developers">
              <LandingIcon name="command" size={18} /> For developers
            </Audience>
            {hasDemoPatients && (
              <Audience data-testid="landing-synthetic-demo-data">
                <LandingIcon name="shield" size={18} /> Synthetic demo data
              </Audience>
            )}
          </Audiences>
        </div>
        <HeroDiagram />
      </HeroGrid>
    </PageWidth>
  </HeroBand>
);

export default HeroSection;
