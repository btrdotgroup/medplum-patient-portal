import { useStyletron } from "baseui";
import type { FC } from "react";

import { PATIENT_CARD } from "./clinics-geometry";
import GatheredRecordRow from "./gathered-record-row";
import { GATHERED_PATIENT, GATHERED_RECORDS } from "./sign-in-content";

const GatheredPatientCard: FC = () => {
  const [, { colors }] = useStyletron();
  return (
    <g transform={`translate(${PATIENT_CARD.left} ${PATIENT_CARD.top})`}>
      <rect
        width={PATIENT_CARD.width}
        height={PATIENT_CARD.height}
        rx={12}
        fill={colors.backgroundPrimary}
      />
      <circle cx={34} cy={36} r={16} fill={colors.contentPrimary} />
      <text
        x={34}
        y={36}
        dominantBaseline="central"
        textAnchor="middle"
        fontSize={11}
        fontWeight={700}
        fill={colors.contentInversePrimary}
      >
        {GATHERED_PATIENT.initials}
      </text>
      <text
        x={60}
        y={32}
        fontSize={13}
        fontWeight={600}
        fill={colors.contentPrimary}
      >
        {GATHERED_PATIENT.name}
      </text>
      <text x={60} y={48} fontSize={11} fill={colors.contentSecondary}>
        {GATHERED_PATIENT.summary}
      </text>
      <line
        x1={18}
        x2={PATIENT_CARD.width - 18}
        y1={68}
        y2={68}
        stroke={colors.gray100}
      />
      {GATHERED_RECORDS.map((gatheredRecord, index) => (
        <GatheredRecordRow
          key={gatheredRecord.record}
          gatheredRecord={gatheredRecord}
          baseline={94 + index * 28}
        />
      ))}
    </g>
  );
};

export default GatheredPatientCard;
