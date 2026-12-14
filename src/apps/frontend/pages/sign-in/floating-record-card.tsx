import { useStyletron } from "baseui";
import type { FC } from "react";

import { RECORD_HEIGHT, RECORD_WIDTH } from "./clinics-geometry";
import IllustrationSourceBadge from "./illustration-source-badge";
import type { FloatingRecord } from "./sign-in-content";

interface FloatingRecordCardProperties {
  record: FloatingRecord;
}

const FloatingRecordCard: FC<FloatingRecordCardProperties> = ({ record }) => {
  const [, { colors }] = useStyletron();
  return (
    <g transform={`translate(${record.left} ${record.top})`}>
      <rect
        width={RECORD_WIDTH}
        height={RECORD_HEIGHT}
        rx={10}
        fill={colors.backgroundPrimary}
      />
      <IllustrationSourceBadge
        source={record.source}
        left={14}
        top={16}
        size={24}
      />
      <text
        x={50}
        y={25}
        fontSize={12.5}
        fontWeight={600}
        fill={colors.contentPrimary}
      >
        {record.source.name}
      </text>
      <text x={50} y={41} fontSize={11} fill={colors.contentSecondary}>
        {record.record}
      </text>
    </g>
  );
};

export default FloatingRecordCard;
