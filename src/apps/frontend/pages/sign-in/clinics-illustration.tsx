import { useStyletron } from "baseui";
import type { FC } from "react";

import { VIEW_HEIGHT, VIEW_WIDTH, drawTrail } from "./clinics-geometry";
import FloatingRecordCard from "./floating-record-card";
import GatheredPatientCard from "./gathered-patient-card";
import { FLOATING_RECORDS } from "./sign-in-content";

const ClinicsIllustration: FC = () => {
  const [, theme] = useStyletron();
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      preserveAspectRatio="xMidYMax meet"
      fontFamily={theme.typography.LabelSmall.fontFamily}
      aria-hidden="true"
      data-testid="sign-in-illustration"
    >
      {FLOATING_RECORDS.map((record) => (
        <path
          key={record.source.name}
          d={drawTrail(record)}
          fill="none"
          stroke={theme.colors.contentInverseSecondary}
          strokeWidth={8}
          strokeDasharray="22 30"
        />
      ))}
      {FLOATING_RECORDS.map((record) => (
        <FloatingRecordCard key={record.source.name} record={record} />
      ))}
      <GatheredPatientCard />
    </svg>
  );
};

export default ClinicsIllustration;
