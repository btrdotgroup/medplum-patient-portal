import type { FC } from "react";

import { EXAMPLE_RECORDS, EXAMPLE_SOURCES } from "./landing-content";
import { landingTheme } from "./landing-theme";
import useMotionAllowed from "./motion-allowed.hook";

const { colors, typography } = landingTheme;
const FONT_FAMILY = typography.landingBody.fontFamily;

const HeroRecordCard: FC = () => {
  const isMotionAllowed = useMotionAllowed();
  return (
    <g transform="translate(334 20)">
      <rect width="266" height="384" rx="16" fill={colors.contentPrimary} />
      <text
        x="22"
        y="42"
        fontFamily={FONT_FAMILY}
        fontSize="18"
        fontWeight="700"
        fill={colors.contentInversePrimary}
      >
        Your record
      </text>
      <rect
        x="176"
        y="24"
        width="70"
        height="26"
        rx="13"
        fill={colors.landingDarkBorder}
      />
      <text
        x="211"
        y="41.5"
        textAnchor="middle"
        fontFamily={FONT_FAMILY}
        fontSize="12"
        fontWeight="600"
        fill={colors.contentInversePrimary}
      >
        {`${EXAMPLE_SOURCES.length} sources`}
      </text>
      {EXAMPLE_RECORDS.map((record, index) => (
        <g key={record.kind} transform={`translate(16 ${78 + index * 76})`}>
          <g opacity={isMotionAllowed ? 0 : 1}>
            {isMotionAllowed && (
              <animate
                attributeName="opacity"
                from="0"
                to="1"
                dur="0.6s"
                begin={`${0.5 + index * 0.18}s`}
                fill="freeze"
              />
            )}
            <rect
              width="234"
              height="60"
              rx="10"
              fill={colors.landingDarkSurface}
            />
            <text
              x="12"
              y="26"
              fontFamily={FONT_FAMILY}
              fontSize="13"
              fontWeight="600"
              fill={colors.contentInversePrimary}
            >
              {record.kind}
            </text>
            <rect
              x="12"
              y="36"
              width="54"
              height="7"
              rx="3.5"
              fill={colors.contentInversePrimary}
              opacity=".35"
            />
            <rect
              x="106"
              y="17"
              width="118"
              height="26"
              rx="13"
              fill={colors.contentInversePrimary}
            />
            <text
              x="165"
              y="34"
              textAnchor="middle"
              fontFamily={FONT_FAMILY}
              fontSize="10.5"
              fontWeight="600"
              fill={colors.contentPrimary}
            >
              {record.source}
            </text>
          </g>
        </g>
      ))}
    </g>
  );
};

export default HeroRecordCard;
