import { styled } from "baseui";
import { Button } from "baseui/button";
import type { FC } from "react";

import routes from "../../constants/routes";
import { BrandName } from "./brand-mark";
import { color, media, size, text } from "./landing-theme";
import { Brand, focusRing, landingButton, PageWidth } from "./landing-styles";

const HeaderBar = styled("header", {
  position: "sticky",
  top: 0,
  zIndex: 40,
  backgroundColor: color.headerVeil,
  borderBottom: `${size.hairline} solid ${color.gray200}`,
});

const HeaderRow = styled("div", {
  display: "flex",
  alignItems: "center",
  gap: "32px",
  height: size.headerHeight,
  [media.tablet]: { justifyContent: "space-between" },
});

const SectionLinks = styled("nav", {
  display: "flex",
  gap: "28px",
  marginLeft: "auto",
  [media.tablet]: { display: "none" },
});

const SectionLink = styled("a", {
  ...text.navigation,
  color: color.ink,
  textDecoration: "none",
  ":hover": { textDecoration: "underline", textUnderlineOffset: "4px" },
  ...focusRing(),
});

const LandingHeader: FC<{ hasDemoPatients: boolean }> = ({
  hasDemoPatients,
}) => (
  <HeaderBar>
    <PageWidth>
      <HeaderRow>
        <Brand href="#top">
          <BrandName />
          <span className="visually-hidden">, back to top</span>
        </Brand>
        <SectionLinks aria-label="Sections">
          <SectionLink href="#inside">What&apos;s inside</SectionLink>
          {hasDemoPatients && (
            <SectionLink
              href="#demo"
              data-testid="landing-header-demo-patients"
            >
              Demo patients
            </SectionLink>
          )}
          <SectionLink href="#developers">Developers</SectionLink>
        </SectionLinks>
        <Button
          href={routes.SIGN_IN}
          overrides={landingButton({
            look: "secondary",
            isSmall: true,
            isRouterLink: true,
          })}
          data-testid="landing-header-sign-in"
        >
          Sign in
        </Button>
      </HeaderRow>
    </PageWidth>
  </HeaderBar>
);

export default LandingHeader;
