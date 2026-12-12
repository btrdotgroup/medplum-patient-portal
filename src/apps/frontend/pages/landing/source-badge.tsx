import { Tag, KIND as TAG_KIND, SIZE as TAG_SIZE } from "baseui/tag";
import type { FC } from "react";

import { landingTheme, SOURCE_SHADES } from "./landing-theme";
import findShadeIndex from "./source-shade";

const { colors } = landingTheme;

export const SourceDot: FC<{ source: string }> = ({ source }) => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <circle
      cx="5"
      cy="5"
      r="4.25"
      fill={colors[SOURCE_SHADES[findShadeIndex(source)]]}
      stroke={colors.contentPrimary}
      strokeWidth="1.5"
    />
  </svg>
);

const SourceBadge: FC<{ source: string }> = ({ source }) => (
  <Tag
    closeable={false}
    kind={TAG_KIND.neutral}
    size={TAG_SIZE.small}
    contentMaxWidth={null}
    startEnhancer={() => <SourceDot source={source} />}
  >
    {source}
  </Tag>
);

export default SourceBadge;
