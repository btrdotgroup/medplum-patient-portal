import { Avatar } from "baseui/avatar";
import { Block, type BlockProps } from "baseui/block";
import { Card } from "baseui/card";
import { ListItem, ListItemLabel, SHAPE as LIST_SHAPE } from "baseui/list";
import {
  HIERARCHY as TAG_HIERARCHY,
  KIND as TAG_KIND,
  SIZE as TAG_SIZE,
  Tag,
} from "baseui/tag";
import type { FC, PropsWithChildren, ReactNode } from "react";

import { landingTheme } from "./landing-theme";

const { colors } = landingTheme;

type Responsive = string | string[];

export interface TourDrawingProperties {
  today: Date;
}

interface DrawingProperties extends BlockProps {
  columns?: Responsive;
  testIdentifier?: string;
}

export const Drawing: FC<PropsWithChildren<DrawingProperties>> = ({
  children,
  columns = "minmax(0, 1fr)",
  testIdentifier,
  ...properties
}) => (
  <Block
    display="grid"
    gridTemplateColumns={columns}
    gridGap="landingSpace12"
    paddingLeft={["landingSpace16", "landingSpace28"]}
    paddingRight={["landingSpace16", "landingSpace28"]}
    data-testid={testIdentifier}
    {...properties}
  >
    {children}
  </Block>
);

interface DrawingCardProperties {
  gridColumn?: Responsive;
  gridRow?: Responsive;
  testIdentifier?: string;
}

export const DrawingCard: FC<PropsWithChildren<DrawingCardProperties>> = ({
  children,
  gridColumn,
  gridRow,
  testIdentifier,
}) => (
  <Block
    display="grid"
    gridColumn={gridColumn}
    gridRow={gridRow}
    minWidth="0"
    data-testid={testIdentifier}
  >
    <Card>
      <Block display="grid" gridGap="landingSpace6">
        {children}
      </Block>
    </Card>
  </Block>
);

export const Kicker: FC<PropsWithChildren<{ icon?: ReactNode }>> = ({
  children,
  icon,
}) => (
  <Block
    as="span"
    display="grid"
    gridAutoFlow="column"
    gridAutoColumns="max-content"
    alignItems="center"
    gridColumnGap="landingSpace6"
    font="landingCaption"
    color="contentSecondary"
  >
    {icon}
    {children}
  </Block>
);

export const CardHeader: FC<PropsWithChildren> = ({ children }) => (
  <Block
    display="flex"
    alignItems="center"
    justifyContent="space-between"
    gridGap="landingSpace10"
  >
    {children}
  </Block>
);

export const Strong: FC<
  PropsWithChildren<{ isMuted?: boolean; testIdentifier?: string }>
> = ({ children, isMuted = false, testIdentifier }) => (
  <Block
    as="b"
    font="landingDrawingStrong"
    color={isMuted ? "contentSecondary" : "contentPrimary"}
    data-testid={testIdentifier}
  >
    {children}
  </Block>
);

export const BigTitle: FC<PropsWithChildren> = ({ children }) => (
  <Block as="b" font="landingDrawingTitle" color="contentPrimary">
    {children}
  </Block>
);

export const VisitTime: FC<PropsWithChildren<{ testIdentifier: string }>> = ({
  children,
  testIdentifier,
}) => (
  <Block as="span" font="landingDrawingTime" data-testid={testIdentifier}>
    {children}
  </Block>
);

export const Byline: FC<PropsWithChildren> = ({ children }) => (
  <Block
    as="span"
    display="flex"
    flexWrap
    alignItems="center"
    gridGap="landingSpace6"
    font="landingDrawingText"
    color="contentSecondary"
  >
    {children}
  </Block>
);

export const MutedText: FC<PropsWithChildren<{ isBlock?: boolean }>> = ({
  children,
  isBlock = false,
}) => (
  <Block
    as="span"
    display={isBlock ? "block" : "inline"}
    font="landingDrawingText"
    color="contentSecondary"
  >
    {children}
  </Block>
);

export const DrawingAvatar: FC<{ name: string; isSmall?: boolean }> = ({
  isSmall = false,
  name,
}) => (
  <Avatar
    name={name}
    size={isSmall ? "landingAvatarRow" : "landingAvatar"}
    overrides={{ Root: { props: { "aria-hidden": "true" } } }}
  />
);

interface RowListProperties {
  rows: { title: ReactNode; note?: ReactNode; end?: ReactNode }[];
}

export const RowList: FC<RowListProperties> = ({ rows }) => (
  <Block as="ul" display="grid" gridGap="landingSpace8" margin="0" padding="0">
    {rows.map(({ end, note, title }, index) => (
      <ListItem
        key={index}
        shape={LIST_SHAPE.ROUND}
        endEnhancer={end ? () => end : undefined}
        overrides={{ Root: { props: { "data-testid": "tour-row" } } }}
      >
        <ListItemLabel description={note}>{title}</ListItemLabel>
      </ListItem>
    ))}
  </Block>
);

export const ProfileRow: FC<PropsWithChildren> = ({ children }) => (
  <Block
    as="p"
    display="flex"
    alignItems="center"
    justifyContent="space-between"
    flexWrap
    gridGap="landingSpace8"
    font="landingDrawingRegular"
    margin="0"
    paddingTop="landingSpace6"
    paddingBottom="landingSpace6"
  >
    {children}
  </Block>
);

interface StatusTagProperties {
  text: string;
  isHighlighted?: boolean;
}

export const StatusTag: FC<StatusTagProperties> = ({
  isHighlighted = false,
  text,
}) => (
  <Tag
    closeable={false}
    kind={isHighlighted ? TAG_KIND.black : TAG_KIND.neutral}
    hierarchy={isHighlighted ? TAG_HIERARCHY.primary : TAG_HIERARCHY.secondary}
    size={TAG_SIZE.small}
    contentMaxWidth={null}
  >
    {text}
  </Tag>
);

interface ReferenceRangeProperties {
  low: number;
  high: number;
  value: number;
}

export const ReferenceRange: FC<ReferenceRangeProperties> = ({
  high,
  low,
  value,
}) => (
  <Block marginTop="landingSpace6" marginBottom="landingSpace2">
    <svg
      width="100%"
      height="20"
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect
        y="5"
        width="100"
        height="10"
        rx="5"
        fill={colors.backgroundTertiary}
      />
      <rect
        x={low}
        y="5"
        width={high - low}
        height="10"
        rx="5"
        fill={colors.landingGray300}
      />
      <rect x={value - 1} width="2" height="20" fill={colors.contentPrimary} />
    </svg>
  </Block>
);
