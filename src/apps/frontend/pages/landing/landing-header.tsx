import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import type { FC } from "react";

import { RouterLink } from "../../components";
import routes from "../../constants/routes";
import { BrandName } from "./brand-mark";
import { PageWidth } from "./landing-parts";

const SectionLink: FC<{
  href: string;
  label: string;
  testIdentifier?: string;
}> = ({ href, label, testIdentifier }) => (
  <Button
    href={href}
    kind={KIND.tertiary}
    size={SIZE.compact}
    overrides={
      testIdentifier
        ? { BaseButton: { props: { "data-testid": testIdentifier } } }
        : undefined
    }
  >
    {label}
  </Button>
);

const LandingHeader: FC<{ hasDemoPatients: boolean }> = ({
  hasDemoPatients,
}) => (
  <Block
    as="header"
    backgroundColor="backgroundPrimary"
    data-testid="landing-header"
  >
    <PageWidth>
      <Block
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        gridGap={["landingSpace8", "landingSpace32"]}
        height="landingHeaderHeight"
      >
        <Button
          href="#top"
          kind={KIND.tertiary}
          size={SIZE.compact}
          aria-label="Patient portal, back to top"
        >
          <BrandName />
        </Button>
        <Block
          as="nav"
          aria-label="Sections"
          display={["none", "none", "flex", "flex"]}
          gridGap="landingSpace8"
          marginLeft="auto"
        >
          <SectionLink href="#inside" label="What's inside" />
          {hasDemoPatients && (
            <SectionLink
              href="#demo"
              label="Demo patients"
              testIdentifier="landing-header-demo-patients"
            />
          )}
          <SectionLink href="#developers" label="Developers" />
        </Block>
        <Button
          href={routes.SIGN_IN}
          kind={KIND.secondary}
          size={SIZE.compact}
          overrides={{
            BaseButton: {
              props: {
                $as: RouterLink,
                "data-testid": "landing-header-sign-in",
              },
            },
          }}
        >
          <Block as="span" whiteSpace="nowrap">
            Sign in
          </Block>
        </Button>
      </Block>
    </PageWidth>
  </Block>
);

export default LandingHeader;
