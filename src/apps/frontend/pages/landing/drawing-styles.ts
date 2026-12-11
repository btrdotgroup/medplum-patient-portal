import { styled, withStyle } from "baseui";

import { centered, corners, padding } from "./landing-styles";
import { color, media, size, text } from "./landing-theme";

export const Drawing = styled("div", {
  ...padding("0", "28px"),
  [media.phone]: padding("0", "16px"),
});

export const DrawingStack = withStyle(Drawing, {
  display: "grid",
  gap: "12px",
});

export const Card = styled<"div", { $isPast?: boolean }>(
  "div",
  ({ $isPast = false }) => ({
    backgroundColor: $isPast ? color.gray50 : color.white,
    border: `${size.hairline} solid ${color.gray200}`,
    ...corners(size.cardRadius),
    ...padding("16px", size.cardPaddingHorizontal),
    display: "grid",
    gap: "6px",
    alignContent: "start",
    minWidth: 0,
  }),
);

export const Kicker = styled("span", {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  ...text.caption,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: color.secondary,
});

export const CardHeader = styled<"div", { $isStart?: boolean }>(
  "div",
  ({ $isStart = false }) => ({
    display: "flex",
    alignItems: "center",
    justifyContent: $isStart ? "flex-start" : "space-between",
    gap: "10px",
  }),
);

export const Strong = styled<"b", { $isMuted?: boolean }>(
  "b",
  ({ $isMuted = false }) => ({
    ...text.drawingStrong,
    color: $isMuted ? color.secondary : color.ink,
  }),
);

export const BigTitle = styled("b", text.drawingTitle);

export const VisitTime = styled("span", text.drawingTime);

export const Byline = styled("span", {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "6px",
  ...text.drawingText,
  color: color.secondary,
});

export const MutedText = styled("span", {
  ...text.drawingText,
  color: color.secondary,
});

export const Avatar = styled<
  "span",
  { $isLight?: boolean; $isSmall?: boolean }
>("span", ({ $isLight = false, $isSmall = false }) => ({
  ...centered,
  flex: "none",
  width: $isSmall ? size.avatarRow : size.avatar,
  height: $isSmall ? size.avatarRow : size.avatar,
  ...corners("50%"),
  backgroundColor: $isLight ? color.gray100 : color.ink,
  color: $isLight ? color.ink : color.white,
  ...($isSmall ? text.avatarSmall : text.avatar),
}));

export const ListRow = styled("p", {
  marginTop: 0,
  marginBottom: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "10px",
  backgroundColor: color.white,
  border: `${size.hairline} solid ${color.gray200}`,
  ...corners(size.smallCardRadius),
  ...padding("10px", "12px"),
  ...text.drawingRow,
});

export const RowNote = styled("small", {
  display: "block",
  ...text.drawingSmall,
  color: color.secondary,
});
