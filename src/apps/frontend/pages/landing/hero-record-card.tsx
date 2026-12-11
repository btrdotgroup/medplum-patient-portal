import { styled } from "baseui";
import type { FC } from "react";

import { EXAMPLE_RECORDS, EXAMPLE_SOURCES } from "./landing-content";
import { RISE } from "./landing-motion";
import { color, media, motion, text } from "./landing-theme";

const CardHeading = styled("text", {
  ...text.drawingCardHeading,
  fill: color.white,
});

const SourceCount = styled("text", { ...text.drawingChip, fill: color.white });

const RecordKind = styled("text", { ...text.drawingKind, fill: color.white });

const RecordSource = styled("text", {
  ...text.drawingSourceSmall,
  letterSpacing: 0,
  fill: color.ink,
});

const RecordRow = styled<"g", { $index: number }>("g", ({ $index }) => ({
  [media.motion]: {
    opacity: 0,
    animationName: RISE,
    animationDuration: motion.rise,
    animationTimingFunction: motion.easeOut,
    animationFillMode: "forwards",
    animationDelay: `${0.5 + $index * 0.18}s`,
  },
}));

const HeroRecordCard: FC = () => (
  <g transform="translate(334 20)">
    <rect width="266" height="384" rx="16" fill={color.ink} />
    <CardHeading x="22" y="42">
      Your record
    </CardHeading>
    <rect
      x="176"
      y="24"
      width="70"
      height="26"
      rx="13"
      fill={color.darkBorder}
    />
    <SourceCount x="211" y="41.5" textAnchor="middle">
      {`${EXAMPLE_SOURCES.length} sources`}
    </SourceCount>
    {EXAMPLE_RECORDS.map((record, index) => (
      <g key={record.kind} transform={`translate(16 ${78 + index * 76})`}>
        <RecordRow $index={index}>
          <rect width="234" height="60" rx="10" fill={color.darkSurface} />
          <RecordKind x="12" y="26">
            {record.kind}
          </RecordKind>
          <rect
            x="12"
            y="36"
            width="54"
            height="7"
            rx="3.5"
            fill={color.white}
            opacity=".35"
          />
          <rect
            x="106"
            y="17"
            width="118"
            height="26"
            rx="13"
            fill={color.white}
          />
          <RecordSource x="165" y="34" textAnchor="middle">
            {record.source}
          </RecordSource>
        </RecordRow>
      </g>
    ))}
  </g>
);

export default HeroRecordCard;
