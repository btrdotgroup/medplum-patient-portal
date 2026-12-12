import { Block, type BlockProps } from "baseui/block";
import type { FC, PropsWithChildren } from "react";

export const PageWidth: FC<PropsWithChildren> = ({ children }) => (
  <Block
    maxWidth="landingPageContent"
    marginLeft="auto"
    marginRight="auto"
    paddingLeft={[
      "landingGutterTablet",
      "landingGutterTablet",
      "landingGutter",
      "landingGutter",
    ]}
    paddingRight={[
      "landingGutterTablet",
      "landingGutterTablet",
      "landingGutter",
      "landingGutter",
    ]}
  >
    {children}
  </Block>
);

interface SectionProperties extends BlockProps {
  identifier: string;
  isGray?: boolean;
}

export const Section: FC<PropsWithChildren<SectionProperties>> = ({
  children,
  identifier,
  isGray = false,
  ...properties
}) => (
  <Block
    as="section"
    id={identifier}
    aria-labelledby={`${identifier}-heading`}
    paddingTop={[
      "landingSectionTablet",
      "landingSectionTablet",
      "landingSection",
      "landingSection",
    ]}
    paddingBottom={[
      "landingSectionTablet",
      "landingSectionTablet",
      "landingSection",
      "landingSection",
    ]}
    backgroundColor={isGray ? "backgroundSecondary" : "backgroundPrimary"}
    {...properties}
  >
    <PageWidth>{children}</PageWidth>
  </Block>
);

interface SectionHeadProperties {
  identifier: string;
  heading: string;
  subheading: string;
  isCentered?: boolean;
}

export const SectionHead: FC<SectionHeadProperties> = ({
  heading,
  identifier,
  isCentered = false,
  subheading,
}) => (
  <Block
    display="grid"
    justifyItems={isCentered ? "center" : "start"}
    marginBottom="landingSpace40"
  >
    <Block
      as="h2"
      id={`${identifier}-heading`}
      font="landingSectionHeading"
      color="contentPrimary"
      margin="0"
    >
      {heading}
    </Block>
    <Block
      as="p"
      font="landingSubheading"
      color="contentSecondary"
      marginTop="landingSpace10"
      marginBottom="0"
    >
      {subheading}
    </Block>
  </Block>
);

export const Eyebrow: FC<PropsWithChildren> = ({ children }) => (
  <Block
    as="p"
    font="landingLabel"
    color="contentSecondary"
    marginTop="0"
    marginBottom="landingSpace20"
  >
    {children}
  </Block>
);

export const PlainList: FC<PropsWithChildren<BlockProps>> = ({
  children,
  ...properties
}) => (
  <Block role="list" {...properties}>
    {children}
  </Block>
);

export const PlainListItem: FC<PropsWithChildren<BlockProps>> = ({
  children,
  ...properties
}) => (
  <Block role="listitem" {...properties}>
    {children}
  </Block>
);
