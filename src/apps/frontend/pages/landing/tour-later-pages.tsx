import { styled, withStyle } from "baseui";

import {
  Card,
  CardHeader,
  Drawing,
  ListRow,
  RowNote,
  Strong,
} from "./drawing-styles";
import LandingIcon from "./landing-icon";
import { centered, corners, padding } from "./landing-styles";
import { color, media, size, text } from "./landing-theme";
import SourceBadge from "./source-badge";
import { ReferenceRange, StatusTag } from "./tour-marks";

const PRESCRIPTIONS = [
  {
    name: "Triamcinolone 0.1% cream",
    instruction:
      "Apply a thin layer to affected skin twice daily for up to 14 days, as prescribed.",
    prescriber: "Dr. Mira Chen",
    source: "Oak Dermatology",
    date: "Oct 20, 2026",
    status: "Active",
  },
  {
    name: "Cetirizine 10 mg tablet",
    instruction:
      "Take one tablet by mouth once daily when allergy symptoms occur.",
    prescriber: "Dr. Ruth Alvarez",
    source: "Pine Family Clinic",
    date: "Sep 14, 2026",
    status: "Active",
  },
  {
    name: "Cetirizine 10 mg tablet",
    instruction: "Take one tablet by mouth once daily for 14 days.",
    prescriber: "Dr. Mira Chen",
    source: "Oak Dermatology",
    date: "Jun 3, 2025",
    status: "Completed",
  },
];

const HEALTH_RECORDS = [
  {
    name: "Eczema",
    kind: "Condition",
    date: "Oct 20, 2026",
    source: "Oak Dermatology",
  },
  {
    name: "Blood pressure 118/76 mmHg",
    kind: "Measurement",
    date: "Oct 20, 2026",
    source: "Oak Dermatology",
  },
  {
    name: "Seasonal allergic rhinitis",
    kind: "Condition",
    date: "Sep 14, 2026",
    source: "Pine Family Clinic",
  },
  {
    name: "Grass pollen",
    kind: "Allergy",
    date: "Sep 14, 2026",
    source: "Pine Family Clinic",
  },
  {
    name: "Body weight 68 kg",
    kind: "Measurement",
    date: "Sep 14, 2026",
    source: "Pine Family Clinic",
  },
  {
    name: "Influenza vaccine",
    kind: "Immunization",
    date: "Oct 6, 2025",
    source: "Pine Family Clinic",
  },
  {
    name: "Skin biopsy",
    kind: "Procedure",
    date: "Mar 12, 2024",
    source: "Oak Dermatology",
  },
  {
    name: "Penicillin · unconfirmed",
    kind: "Allergy",
    date: "Mar 12, 2024",
    source: "Oak Dermatology",
  },
];

const MedicationsList = withStyle(Drawing, { display: "grid", gap: "10px" });

const PrescriptionCard = withStyle(Card, {
  gridTemplateColumns: "38px minmax(0, 1fr) auto",
  alignItems: "center",
  gap: "14px",
  [media.phone]: { gridTemplateColumns: "1fr", gap: "8px" },
});

const PillIcon = styled("span", {
  ...centered,
  width: size.pillIcon,
  height: size.pillIcon,
  ...corners(size.smallCardRadius),
  backgroundColor: color.gray100,
  [media.phone]: { display: "none" },
});

const PrescriptionText = styled("div", {
  display: "grid",
  gap: "2px",
  minWidth: 0,
});

const Instruction = styled<"span", { $isPast: boolean }>(
  "span",
  ({ $isPast }) => ({
    ...text.drawingText,
    color: $isPast ? color.secondary : color.ink,
  }),
);

const Prescriber = styled("span", {
  ...text.drawingSmall,
  color: color.secondary,
});

const ResultsGrid = withStyle(Drawing, {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "12px",
  [media.phone]: { gridTemplateColumns: "1fr" },
});

const ResultCard = withStyle(Card, { gap: "8px" });

const Flag = styled("span", {
  ...text.drawingFlag,
  backgroundColor: color.ink,
  color: color.white,
  ...corners("4px"),
  ...padding("2px", "8px"),
});

const ResultValue = styled("p", {
  marginTop: 0,
  marginBottom: 0,
  ...text.drawingValue,
});

const ResultUnit = styled("small", {
  ...text.drawingUnit,
  color: color.secondary,
});

const ResultFooter = styled("div", {
  display: "flex",
  justifyContent: "space-between",
  gap: "8px",
  ...text.drawingSmall,
  color: color.secondary,
});

const RecordsArea = withStyle(Drawing, { display: "grid", gap: "10px" });

const SortChoice = styled("div", {
  display: "inline-flex",
  justifySelf: "start",
  backgroundColor: color.gray100,
  ...corners(size.radius),
  ...padding(size.segmentPadding, size.segmentPadding),
  marginBottom: "8px",
  ...text.segment,
});

const SortOption = styled<"span", { $isChosen?: boolean }>(
  "span",
  ({ $isChosen = false }) => ({
    ...padding("5px", "12px"),
    ...corners(size.tabIconRadius),
    color: $isChosen ? color.ink : color.secondary,
    backgroundColor: $isChosen ? color.white : "transparent",
    boxShadow: $isChosen ? `0 1px 2px ${color.raisedShadow}` : "none",
  }),
);

const RecordsCard = withStyle(Card, { ...padding("8px", "8px"), gap: "4px" });

const RecordRow = withStyle(ListRow, {
  borderTopWidth: 0,
  borderRightWidth: 0,
  borderBottomWidth: 0,
  borderLeftWidth: 0,
  ...corners(size.radius),
  ...padding("6px", "8px"),
  ":not(:first-child)": {
    borderTop: `${size.hairline} solid ${color.gray100}`,
    ...corners("0"),
  },
  [media.phone]: { flexWrap: "wrap" },
});

const RecordName = styled("span", { minWidth: 0 });

export const MEDICATIONS_DRAWING = (
  <MedicationsList>
    {PRESCRIPTIONS.map((prescription) => {
      const isPast = prescription.status === "Completed";
      return (
        <PrescriptionCard
          key={`${prescription.name}-${prescription.date}`}
          $isPast={isPast}
        >
          <PillIcon>
            <LandingIcon name="pill" size={18} />
          </PillIcon>
          <PrescriptionText>
            <CardHeader $isStart>
              <Strong $isMuted={isPast}>{prescription.name}</Strong>
              <StatusTag text={prescription.status} isHighlighted={!isPast} />
            </CardHeader>
            <Instruction $isPast={isPast}>
              {prescription.instruction}
            </Instruction>
            <Prescriber>
              {prescription.prescriber} · prescribed {prescription.date}
            </Prescriber>
          </PrescriptionText>
          <SourceBadge source={prescription.source} />
        </PrescriptionCard>
      );
    })}
  </MedicationsList>
);

export const TEST_RESULTS_DRAWING = (
  <ResultsGrid>
    <ResultCard>
      <CardHeader>
        <Strong>Vitamin D</Strong>
        <Flag>Low</Flag>
      </CardHeader>
      <ResultValue>
        24 <ResultUnit>ng/mL</ResultUnit>
      </ResultValue>
      <ReferenceRange low={25} high={83.3} value={20} />
      <ResultFooter>
        <span>Reference range 30–100 ng/mL</span>
        <span>Oct 18, 2026</span>
      </ResultFooter>
      <SourceBadge source="Harbor Laboratory" />
    </ResultCard>
    <ResultCard>
      <CardHeader>
        <Strong>Hemoglobin A1c</Strong>
        <StatusTag text="Normal" />
      </CardHeader>
      <ResultValue>
        5.4 <ResultUnit>%</ResultUnit>
      </ResultValue>
      <ReferenceRange low={25} high={65} value={60} />
      <ResultFooter>
        <span>Reference range 4–5.6 %</span>
        <span>Sep 14, 2026</span>
      </ResultFooter>
      <SourceBadge source="Pine Family Clinic" />
    </ResultCard>
  </ResultsGrid>
);

export const HEALTH_RECORDS_DRAWING = (
  <RecordsArea>
    <SortChoice aria-hidden="true">
      <SortOption $isChosen>Newest first</SortOption>
      <SortOption>By kind</SortOption>
    </SortChoice>
    <RecordsCard>
      {HEALTH_RECORDS.map((record) => (
        <RecordRow key={record.name}>
          <RecordName>
            {record.name}
            <RowNote>
              {record.kind} · {record.date}
            </RowNote>
          </RecordName>
          <SourceBadge source={record.source} />
        </RecordRow>
      ))}
    </RecordsCard>
  </RecordsArea>
);
