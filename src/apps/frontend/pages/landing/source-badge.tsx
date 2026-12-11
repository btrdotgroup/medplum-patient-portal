import { styled } from "baseui";
import type { FC } from "react";

import { color, media, shade, size, text } from "./landing-theme";
import { corners } from "./landing-styles";
import findShadeIndex from "./source-shade";

const Dot = styled<"i", { $shadeIndex: number }>("i", ({ $shadeIndex }) => ({
  flex: "none",
  display: "inline-block",
  width: size.dot,
  height: size.dot,
  ...corners("50%"),
  boxShadow: `inset 0 0 0 1.5px ${color.ink}`,
  backgroundColor: shade[$shadeIndex],
}));

const Badge = styled<"span", { $isInRow: boolean }>("span", ({ $isInRow }) => ({
  display: "inline-flex",
  alignItems: "center",
  justifySelf: "start",
  gap: "6px",
  minWidth: 0,
  height: size.badgeHeight,
  paddingTop: 0,
  paddingBottom: 0,
  paddingLeft: "8px",
  paddingRight: "10px",
  ...corners(size.badgeRadius),
  backgroundColor: color.white,
  color: color.ink,
  boxShadow: `inset 0 0 0 ${size.hairline} ${color.gray300}`,
  ...text.badge,
  letterSpacing: 0,
  whiteSpace: "nowrap",
  ...($isInRow
    ? {
        marginLeft: "auto",
        [media.narrow]: {
          height: "auto",
          marginLeft: 0,
          paddingTop: "4px",
          paddingBottom: "4px",
          ...corners(size.smallCardRadius),
          ...text.badgeNarrow,
          whiteSpace: "normal",
        },
      }
    : {}),
}));

export const SourceDot: FC<{ source: string }> = ({ source }) => (
  <Dot $shadeIndex={findShadeIndex(source)} aria-hidden="true" />
);

interface SourceBadgeProperties {
  source: string;
  isInRow?: boolean;
}

const SourceBadge: FC<SourceBadgeProperties> = ({
  isInRow = false,
  source,
}) => (
  <Badge $isInRow={isInRow}>
    <SourceDot source={source} />
    {source}
  </Badge>
);

export default SourceBadge;
