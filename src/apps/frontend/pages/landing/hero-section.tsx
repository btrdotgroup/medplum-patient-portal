import { Block } from "baseui/block";
import { Button, KIND } from "baseui/button";
import { useRef, type FC } from "react";

import { RouterLink } from "../../components";
import routes from "../../constants/routes";
import { usePageTitle, useSessionEndFocus } from "../../hooks";
import HeroDiagram from "./hero-diagram";
import LandingIcon, { type LandingIconName } from "./landing-icon";
import { Eyebrow, PageWidth, PlainList, PlainListItem } from "./landing-parts";

const TITLE = "Your health, connected";

interface HeroSectionProperties {
  hasDemoPatients: boolean;
  isSignUpEnabled: boolean;
}

const HeroHeading: FC = () => {
  const headingReference = useRef<HTMLHeadingElement>(null);
  useSessionEndFocus(headingReference);
  usePageTitle(TITLE);

  return (
    <Block font="landingDisplay" maxWidth="landingDisplayWidth">
      <Block
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        id="top-heading"
        font="landingDisplay"
        color="contentPrimary"
        margin="0"
        data-testid="landing-heading"
      >
        {TITLE}
      </Block>
    </Block>
  );
};

const HeroActions: FC<HeroSectionProperties> = ({
  hasDemoPatients,
  isSignUpEnabled,
}) => (
  <Block
    display="flex"
    flexWrap
    gridGap="landingSpace12"
    marginTop="landingSpace32"
  >
    {hasDemoPatients && (
      <Button
        href="#demo"
        endEnhancer={<LandingIcon name="arrow" size={18} />}
        data-testid="try-demo-patient"
      >
        Try a demo patient
      </Button>
    )}
    {isSignUpEnabled && (
      <Button
        href={routes.SIGN_UP}
        kind={KIND.secondary}
        overrides={{ BaseButton: { props: { $as: RouterLink } } }}
        data-testid="landing-create-account"
      >
        Create account
      </Button>
    )}
    <Button
      href={routes.SIGN_IN}
      kind={KIND.secondary}
      overrides={{ BaseButton: { props: { $as: RouterLink } } }}
      data-testid="landing-sign-in"
    >
      Sign in
    </Button>
  </Block>
);

const Audience: FC<{
  icon: LandingIconName;
  label: string;
  testIdentifier: string;
}> = ({ icon, label, testIdentifier }) => (
  <PlainListItem
    display="grid"
    gridAutoFlow="column"
    alignItems="center"
    gridColumnGap="landingSpace6"
    data-testid={testIdentifier}
  >
    <LandingIcon name={icon} size={18} />
    {label}
  </PlainListItem>
);

const HeroSection: FC<HeroSectionProperties> = ({
  hasDemoPatients,
  isSignUpEnabled,
}) => (
  <Block
    as="section"
    id="top"
    aria-labelledby="top-heading"
    paddingTop={[
      "landingHeroTopTablet",
      "landingHeroTopTablet",
      "landingHeroTop",
      "landingHeroTop",
    ]}
    paddingBottom={[
      "landingHeroBottomTablet",
      "landingHeroBottomTablet",
      "landingHeroBottom",
      "landingHeroBottom",
    ]}
  >
    <PageWidth>
      <Block
        display="grid"
        gridTemplateColumns={[
          "minmax(0, 1fr)",
          "minmax(0, 1fr)",
          "minmax(0, 1fr)",
          "minmax(0, 0.9fr) minmax(0, 1.1fr)",
        ]}
        gridGap={[
          "landingSpace48",
          "landingSpace48",
          "landingSpace48",
          "landingSpace56",
        ]}
        alignItems="center"
      >
        <div>
          <Eyebrow>Patient portal · open source</Eyebrow>
          <HeroHeading />
          <Block
            as="p"
            font={["landingLedeSmall", "landingLede"]}
            maxWidth="landingLedeWidth"
            marginTop="landingSpace22"
            marginBottom="0"
          >
            One account for the records of every clinic and hospital you visit.
            Each record shows where it came from.
          </Block>
          <HeroActions
            hasDemoPatients={hasDemoPatients}
            isSignUpEnabled={isSignUpEnabled}
          />
          <PlainList
            display="flex"
            flexWrap
            gridGap="landingSpace20"
            marginTop="landingSpace28"
            font="landingSmall"
            color="contentSecondary"
          >
            <Audience
              icon="user"
              label="For patients"
              testIdentifier="landing-audience-patients"
            />
            <Audience
              icon="command"
              label="For developers"
              testIdentifier="landing-audience-developers"
            />
            {hasDemoPatients && (
              <Audience
                icon="shield"
                label="Synthetic demo data"
                testIdentifier="landing-synthetic-demo-data"
              />
            )}
          </PlainList>
        </div>
        <HeroDiagram />
      </Block>
    </PageWidth>
  </Block>
);

export default HeroSection;
