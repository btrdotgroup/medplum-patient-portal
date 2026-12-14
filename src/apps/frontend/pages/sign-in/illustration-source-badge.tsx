import { useStyletron } from "baseui";
import type { FC } from "react";

import type { IllustrationSource, SourceShade } from "./sign-in-content";

const useSourceColors = ({ shade }: IllustrationSource) => {
  const [, { colors }] = useStyletron();
  const shades: Record<SourceShade, { fill: string; ink: string }> = {
    darkest: { fill: colors.contentPrimary, ink: colors.contentInversePrimary },
    dark: { fill: colors.gray700, ink: colors.contentInversePrimary },
    light: { fill: colors.gray300, ink: colors.contentPrimary },
    lightest: { fill: colors.gray100, ink: colors.contentPrimary },
  };
  return shades[shade];
};

interface IllustrationSourceBadgeProperties {
  source: IllustrationSource;
  left: number;
  top: number;
  size: number;
}

const IllustrationSourceBadge: FC<IllustrationSourceBadgeProperties> = ({
  left,
  size,
  source,
  top,
}) => {
  const { fill, ink } = useSourceColors(source);
  return (
    <g transform={`translate(${left} ${top})`}>
      <rect
        width={size}
        height={size}
        rx={size / 4}
        fill={fill}
        data-testid={`illustration-source-badge-${source.initials}`}
      />
      <text
        x={size / 2}
        y={size / 2}
        dominantBaseline="central"
        textAnchor="middle"
        fontSize={size * 0.38}
        fontWeight={700}
        fill={ink}
      >
        {source.initials}
      </text>
    </g>
  );
};

export default IllustrationSourceBadge;
