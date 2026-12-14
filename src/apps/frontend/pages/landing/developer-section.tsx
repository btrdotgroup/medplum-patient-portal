import { ThemeProvider } from "baseui";
import { Avatar } from "baseui/avatar";
import { Block } from "baseui/block";
import { Button, KIND } from "baseui/button";
import { Card } from "baseui/card";
import { KIND as TAG_KIND, SIZE as TAG_SIZE, Tag } from "baseui/tag";
import type { FC } from "react";

import LandingIcon, { type LandingIconName } from "./landing-icon";
import { DEVELOPER_LINKS, DEVELOPER_STEPS } from "./landing-content";
import {
  Eyebrow,
  PlainList,
  PlainListItem,
  Section,
  SectionHead,
} from "./landing-parts";
import { landingDarkSurfaceTheme, landingDarkTheme } from "./landing-theme";
import useMotionAllowed from "./motion-allowed.hook";

const { colors } = landingDarkTheme;

const Steps: FC = () => (
  <Block
    as="ol"
    display="grid"
    gridTemplateColumns={[
      "minmax(0, 1fr)",
      "minmax(0, 1fr)",
      "repeat(3, minmax(0, 1fr))",
      "repeat(3, minmax(0, 1fr))",
    ]}
    gridGap="landingSpace24"
    margin="0"
    padding="0"
  >
    {DEVELOPER_STEPS.map((step, index) => (
      <Block
        as="li"
        key={step.command}
        display="grid"
        gridTemplateColumns={[
          "max-content minmax(0, 1fr)",
          "max-content minmax(0, 1fr)",
          "minmax(0, 1fr)",
          "minmax(0, 1fr)",
        ]}
        justifyItems={["start", "start", "center", "center"]}
        alignItems="center"
        gridGap="landingSpace10"
      >
        <Avatar
          name={String(index + 1)}
          size="landingAvatarTab"
          overrides={{ Root: { props: { "aria-hidden": "true" } } }}
        />
        <Tag
          closeable={false}
          kind={TAG_KIND.neutral}
          size={TAG_SIZE.medium}
          contentMaxWidth={null}
        >
          <Block as="code" font="landingMonoStep" color="contentPrimary">
            {step.command}
          </Block>
        </Tag>
        <Block
          as="span"
          gridColumn={["2", "2", "1", "1"]}
          font="landingSmall"
          color="contentSecondary"
        >
          {step.purpose}
        </Block>
      </Block>
    ))}
  </Block>
);

const ArchitectureWire: FC = () => {
  const isMotionAllowed = useMotionAllowed();
  return (
    <Block display={["none", "block"]} aria-hidden="true">
      <svg
        width="100%"
        height="40"
        viewBox="0 0 120 40"
        preserveAspectRatio="none"
      >
        <line
          x1="0"
          y1="20"
          x2="120"
          y2="20"
          stroke={colors.borderOpaque}
          strokeWidth="1"
        />
        {isMotionAllowed &&
          [0, 1, 2].map((index) => (
            <circle key={index} cy="20" r="3" fill={colors.contentPrimary}>
              <animate
                attributeName="cx"
                from="0"
                to="120"
                dur="2.4s"
                begin={`${index * 0.8}s`}
                repeatCount="indefinite"
              />
            </circle>
          ))}
      </svg>
    </Block>
  );
};

const ArchitectureNode: FC<{
  icon: LandingIconName;
  title: string;
  note: string;
}> = ({ icon, note, title }) => (
  <ThemeProvider theme={landingDarkSurfaceTheme}>
    <Card>
      <Block
        display="grid"
        justifyItems="center"
        gridGap="landingSpace4"
        paddingTop="landingSpace8"
        paddingBottom="landingSpace8"
      >
        <LandingIcon name={icon} size={20} />
        <Block as="b" font="landingArchitectureTitle">
          {title}
        </Block>
        <Block as="small" font="landingSmaller" color="contentSecondary">
          {note}
        </Block>
      </Block>
    </Card>
  </ThemeProvider>
);

const DeveloperArchitecture: FC = () => (
  <Block
    display="grid"
    gridTemplateColumns={[
      "minmax(0, 1fr)",
      "minmax(0, 1fr) minmax(0, 0.3fr) minmax(0, 1fr)",
    ]}
    gridRowGap="landingSpace12"
    alignItems="center"
    justifyItems="stretch"
    maxWidth="landingArchitecture"
    marginTop="landingSpace56"
    marginLeft="auto"
    marginRight="auto"
    data-testid="developer-architecture"
  >
    <ArchitectureNode icon="spark" title="Your portal" note="this code" />
    <ArchitectureWire />
    <ArchitectureNode
      icon="folder"
      title="Your Medplum project"
      note="accounts and records"
    />
    <Block
      as="p"
      gridColumn="1 / -1"
      justifySelf="center"
      font="landingSmall"
      color="contentSecondary"
      margin="0"
      marginTop="landingSpace12"
    >
      <Block as="code" font="landingMonoStep" color="contentPrimary">
        npm run load:example
      </Block>{" "}
      adds the seven example patients.
    </Block>
  </Block>
);

const DeveloperLinks: FC = () => (
  <PlainList
    display="flex"
    flexWrap
    justifyContent="center"
    gridGap="landingSpace12"
    marginTop="landingSpace48"
  >
    {DEVELOPER_LINKS.map((link) => (
      <PlainListItem key={link.title}>
        <Button
          href={link.address}
          kind={KIND.secondary}
          endEnhancer={<LandingIcon name="arrowUpRight" size={18} />}
        >
          {link.title}
        </Button>
      </PlainListItem>
    ))}
  </PlainList>
);

const DeveloperSection: FC = () => (
  <ThemeProvider theme={landingDarkTheme}>
    <Section identifier="developers" color="contentPrimary">
      <Block display="grid" justifyItems="center">
        <Eyebrow>For developers</Eyebrow>
      </Block>
      <SectionHead
        identifier="developers"
        heading="Open source, built on Medplum"
        subheading="Apache License 2.0"
        isCentered
      />
      <Steps />
      <DeveloperArchitecture />
      <DeveloperLinks />
    </Section>
  </ThemeProvider>
);

export default DeveloperSection;
