import { Block } from "baseui/block";
import type { FC, PropsWithChildren } from "react";

import {
  CardHeader,
  Drawing,
  DrawingCard,
  ReferenceRange,
  RowList,
  StatusTag,
  Strong,
  type TourDrawingProperties,
} from "./drawing-parts";
import { formatExampleDay } from "./landing-content";
import LandingIcon from "./landing-icon";
import SourceBadge from "./source-badge";

const PRESCRIPTIONS = [
  {
    name: "Triamcinolone 0.1% cream",
    instruction:
      "Apply a thin layer to affected skin twice daily for up to 14 days, as prescribed.",
    prescriber: "Dr. Mira Chen",
    source: "Oak Dermatology",
    exampleDay: "2026-10-20",
    status: "Active",
  },
  {
    name: "Cetirizine 10 mg tablet",
    instruction:
      "Take one tablet by mouth once daily when allergy symptoms occur.",
    prescriber: "Dr. Ruth Alvarez",
    source: "Pine Family Clinic",
    exampleDay: "2026-09-14",
    status: "Active",
  },
  {
    name: "Cetirizine 10 mg tablet",
    instruction: "Take one tablet by mouth once daily for 14 days.",
    prescriber: "Dr. Mira Chen",
    source: "Oak Dermatology",
    exampleDay: "2025-06-03",
    status: "Completed",
  },
];

const HEALTH_RECORDS = [
  {
    name: "Eczema",
    kind: "Condition",
    exampleDay: "2026-10-20",
    source: "Oak Dermatology",
  },
  {
    name: "Blood pressure 118/76 mmHg",
    kind: "Measurement",
    exampleDay: "2026-10-20",
    source: "Oak Dermatology",
  },
  {
    name: "Seasonal allergic rhinitis",
    kind: "Condition",
    exampleDay: "2026-09-14",
    source: "Pine Family Clinic",
  },
  {
    name: "Grass pollen",
    kind: "Allergy",
    exampleDay: "2026-09-14",
    source: "Pine Family Clinic",
  },
  {
    name: "Body weight 68 kg",
    kind: "Measurement",
    exampleDay: "2026-09-14",
    source: "Pine Family Clinic",
  },
  {
    name: "Influenza vaccine",
    kind: "Immunization",
    exampleDay: "2025-10-06",
    source: "Pine Family Clinic",
  },
  {
    name: "Skin biopsy",
    kind: "Procedure",
    exampleDay: "2024-03-12",
    source: "Oak Dermatology",
  },
  {
    name: "Penicillin · unconfirmed",
    kind: "Allergy",
    exampleDay: "2024-03-12",
    source: "Oak Dermatology",
  },
];

const SmallText: FC<PropsWithChildren<{ isMuted?: boolean }>> = ({
  children,
  isMuted = true,
}) => (
  <Block
    as="span"
    font="landingDrawingSmall"
    color={isMuted ? "contentSecondary" : "contentPrimary"}
  >
    {children}
  </Block>
);

export const MedicationsDrawing: FC<TourDrawingProperties> = ({ today }) => (
  <Drawing>
    {PRESCRIPTIONS.map((prescription) => {
      const isPast = prescription.status === "Completed";
      return (
        <DrawingCard key={`${prescription.name}-${prescription.exampleDay}`}>
          <Block
            display="grid"
            gridTemplateColumns={[
              "minmax(0, 1fr)",
              "max-content minmax(0, 1fr) max-content",
            ]}
            alignItems="center"
            gridGap="landingSpace14"
          >
            <Block
              display={["none", "flex"]}
              alignItems="center"
              justifyContent="center"
              width="landingAvatarRow"
              height="landingAvatarRow"
              backgroundColor="backgroundTertiary"
            >
              <LandingIcon name="pill" size={18} />
            </Block>
            <Block display="grid" gridGap="landingSpace2" minWidth="0">
              <Block
                display="flex"
                flexWrap
                alignItems="center"
                gridGap="landingSpace10"
              >
                <Strong isMuted={isPast}>{prescription.name}</Strong>
                <StatusTag text={prescription.status} isHighlighted={!isPast} />
              </Block>
              <Block
                as="span"
                font="landingDrawingText"
                color={isPast ? "contentSecondary" : "contentPrimary"}
              >
                {prescription.instruction}
              </Block>
              <SmallText>
                {prescription.prescriber} · prescribed{" "}
                {formatExampleDay(prescription.exampleDay, today)}
              </SmallText>
            </Block>
            <SourceBadge source={prescription.source} />
          </Block>
        </DrawingCard>
      );
    })}
  </Drawing>
);

interface Result {
  name: string;
  flag: { text: string; isHighlighted: boolean };
  value: string;
  unit: string;
  range: { low: number; high: number; value: number };
  referenceRange: string;
  exampleDay: string;
  source: string;
}

const RESULTS: Result[] = [
  {
    name: "Vitamin D",
    flag: { text: "Low", isHighlighted: true },
    value: "24",
    unit: "ng/mL",
    range: { low: 25, high: 83.3, value: 20 },
    referenceRange: "Reference range 30–100 ng/mL",
    exampleDay: "2026-10-18",
    source: "Harbor Laboratory",
  },
  {
    name: "Hemoglobin A1c",
    flag: { text: "Normal", isHighlighted: false },
    value: "5.4",
    unit: "%",
    range: { low: 25, high: 65, value: 60 },
    referenceRange: "Reference range 4–5.6 %",
    exampleDay: "2026-09-14",
    source: "Pine Family Clinic",
  },
];

export const TestResultsDrawing: FC<TourDrawingProperties> = ({ today }) => (
  <Drawing columns={["minmax(0, 1fr)", "repeat(2, minmax(0, 1fr))"]}>
    {RESULTS.map((result) => (
      <DrawingCard key={result.name}>
        <CardHeader>
          <Strong>{result.name}</Strong>
          <StatusTag
            text={result.flag.text}
            isHighlighted={result.flag.isHighlighted}
          />
        </CardHeader>
        <Block as="p" font="landingDrawingValue" margin="0">
          {result.value}{" "}
          <Block as="small" font="landingDrawingUnit" color="contentSecondary">
            {result.unit}
          </Block>
        </Block>
        <ReferenceRange {...result.range} />
        <Block
          display="flex"
          flexWrap
          justifyContent="space-between"
          gridGap="landingSpace8"
        >
          <SmallText>{result.referenceRange}</SmallText>
          <SmallText>{formatExampleDay(result.exampleDay, today)}</SmallText>
        </Block>
        <div>
          <SourceBadge source={result.source} />
        </div>
      </DrawingCard>
    ))}
  </Drawing>
);

export const HealthRecordsDrawing: FC<TourDrawingProperties> = ({ today }) => (
  <Drawing>
    <Block display="flex" gridGap="landingSpace6" aria-hidden="true">
      <StatusTag text="Newest first" isHighlighted />
      <StatusTag text="By kind" />
    </Block>
    <RowList
      rows={HEALTH_RECORDS.map((record) => ({
        title: record.name,
        note: `${record.kind} · ${formatExampleDay(record.exampleDay, today)}`,
        end: <SourceBadge source={record.source} />,
      }))}
    />
  </Drawing>
);
