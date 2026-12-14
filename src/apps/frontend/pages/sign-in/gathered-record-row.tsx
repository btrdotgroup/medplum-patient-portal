import { useStyletron } from "baseui";
import type { FC } from "react";

import { PATIENT_CARD } from "./clinics-geometry";
import IllustrationSourceBadge from "./illustration-source-badge";
import type { GatheredRecord } from "./sign-in-content";

interface GatheredRecordRowProperties {
  gatheredRecord: GatheredRecord;
  baseline: number;
}

const GatheredRecordRow: FC<GatheredRecordRowProperties> = ({
  baseline,
  gatheredRecord: { record, source },
}) => {
  const [, { colors }] = useStyletron();
  return (
    <g>
      <IllustrationSourceBadge
        source={source}
        left={18}
        top={baseline - 12}
        size={16}
      />
      <text
        x={44}
        y={baseline}
        fontSize={11.5}
        fontWeight={500}
        fill={colors.contentPrimary}
      >
        {record}
      </text>
      <text
        x={PATIENT_CARD.width - 18}
        y={baseline}
        textAnchor="end"
        fontSize={10.5}
        fill={colors.contentSecondary}
      >
        {source.name}
      </text>
    </g>
  );
};

export default GatheredRecordRow;
