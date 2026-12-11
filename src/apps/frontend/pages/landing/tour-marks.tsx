import { styled } from "baseui";
import type { FC } from "react";

import { corners } from "./landing-styles";
import { color, size, text } from "./landing-theme";

const Tag = styled<"span", { $isHighlighted: boolean }>(
  "span",
  ({ $isHighlighted }) => ({
    flex: "none",
    display: "inline-block",
    paddingTop: "3px",
    paddingBottom: "3px",
    paddingLeft: "9px",
    paddingRight: "9px",
    ...corners(size.tagRadius),
    ...text.statusTag,
    backgroundColor: $isHighlighted ? color.ink : color.gray100,
    color: $isHighlighted ? color.white : color.ink,
  }),
);

interface StatusTagProperties {
  text: string;
  isHighlighted?: boolean;
}

export const StatusTag: FC<StatusTagProperties> = ({
  isHighlighted = false,
  text: tagText,
}) => <Tag $isHighlighted={isHighlighted}>{tagText}</Tag>;

const Range = styled("span", {
  position: "relative",
  display: "block",
  height: size.rangeHeight,
  ...corners(size.rangeRadius),
  backgroundColor: color.gray100,
  marginTop: "6px",
  marginBottom: "2px",
});

const NormalZone = styled<"span", { $low: number; $high: number }>(
  "span",
  ({ $high, $low }) => ({
    position: "absolute",
    top: 0,
    bottom: 0,
    left: `${$low}%`,
    width: `${$high - $low}%`,
    ...corners(size.rangeRadius),
    backgroundColor: color.gray300,
  }),
);

const ValueMarker = styled<"span", { $value: number }>(
  "span",
  ({ $value }) => ({
    position: "absolute",
    top: size.rangeLift,
    left: `${$value}%`,
    width: size.rangeMarkerWidth,
    height: size.rangeMarkerHeight,
    marginLeft: size.rangeMarkerOffset,
    ...corners("2px"),
    backgroundColor: color.ink,
  }),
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
  <Range aria-hidden="true">
    <NormalZone $low={low} $high={high} />
    <ValueMarker $value={value} />
  </Range>
);
