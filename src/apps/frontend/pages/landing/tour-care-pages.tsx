import { Block } from "baseui/block";
import type { FC, ReactNode } from "react";

import {
  BigTitle,
  Byline,
  CardHeader,
  Drawing,
  DrawingAvatar,
  DrawingCard,
  StatusTag,
  Strong,
  type TourDrawingProperties,
} from "./drawing-parts";
import { formatExampleAccessEnd, formatExampleDay } from "./landing-content";
import SourceBadge from "./source-badge";

interface CarePlan {
  title: string;
  status: string;
  exampleDay: string;
  source: string;
  details: { name: string; value: string }[];
}

const CARE_PLANS: CarePlan[] = [
  {
    title: "Eczema care",
    status: "Active",
    exampleDay: "2026-10-20",
    source: "Oak Dermatology",
    details: [
      { name: "Goal", value: "Fewer eczema flare-ups" },
      { name: "Referral", value: "To an allergy clinic for patch testing" },
      { name: "Care team", value: "Dr. Mira Chen, dermatologist" },
    ],
  },
  {
    title: "Dental checkup",
    status: "Completed",
    exampleDay: "2025-04-08",
    source: "Maple Dental",
    details: [
      { name: "Goal", value: "Floss once a day · met" },
      { name: "Care team", value: "Dr. Lena Park, dentist" },
    ],
  },
];

export const CarePlansDrawing: FC<TourDrawingProperties> = ({ today }) => (
  <Drawing
    columns={["minmax(0, 1fr)", "minmax(0, 1.4fr) minmax(0, 1fr)"]}
    alignItems="start"
  >
    {CARE_PLANS.map((plan) => {
      const isPast = plan.status === "Completed";
      const day = formatExampleDay(plan.exampleDay, today);
      return (
        <DrawingCard key={plan.title}>
          <CardHeader>
            {isPast ? (
              <Strong isMuted>{plan.title}</Strong>
            ) : (
              <BigTitle>{plan.title}</BigTitle>
            )}
            <StatusTag text={plan.status} isHighlighted={!isPast} />
          </CardHeader>
          <Byline>
            {isPast ? day : `Since ${day}`} ·{" "}
            <SourceBadge source={plan.source} />
          </Byline>
          <Block as="dl" display="grid" margin="0" marginTop="landingSpace6">
            {plan.details.map((detail) => (
              <Block
                key={detail.name}
                display="grid"
                gridTemplateColumns="minmax(0, 1fr) minmax(0, 2fr)"
                gridColumnGap="landingSpace10"
                paddingTop="landingSpace8"
                paddingBottom="landingSpace8"
                font="landingDrawingText"
              >
                <Block as="dt" color="contentSecondary">
                  {detail.name}
                </Block>
                <Block
                  as="dd"
                  margin="0"
                  font="landingDrawingTextStrong"
                  color={isPast ? "contentSecondary" : "contentPrimary"}
                >
                  {detail.value}
                </Block>
              </Block>
            ))}
          </Block>
        </DrawingCard>
      );
    })}
  </Drawing>
);

interface PersonRowProperties {
  name: string;
  displayName: string;
  note: string;
}

const PersonRow: FC<PersonRowProperties> = ({ displayName, name, note }) => (
  <DrawingCard>
    <Block
      display="grid"
      gridTemplateColumns={[
        "max-content minmax(0, 1fr)",
        "max-content minmax(0, 1fr) max-content",
      ]}
      alignItems="center"
      gridGap="landingSpace14"
    >
      <DrawingAvatar name={name} isSmall />
      <div>
        <Strong>{displayName}</Strong>
        <Block
          as="span"
          display="block"
          font="landingSmaller"
          color="contentSecondary"
        >
          {note}
        </Block>
      </div>
      <Block gridColumn={["2", "auto"]}>
        <StatusTag text="Full access" />
      </Block>
    </Block>
  </DrawingCard>
);

const Heading: FC<{ children: ReactNode }> = ({ children }) => (
  <Block
    as="p"
    font="landingDrawingStrong"
    margin="0"
    marginTop="landingSpace6"
  >
    {children}
  </Block>
);

export const PeopleAndAccessDrawing: FC<TourDrawingProperties> = ({
  today,
}) => (
  <Drawing>
    <PersonRow
      name="Eleanor Walsh"
      displayName="Eleanor Walsh"
      note="Account owner · access to your own record"
    />
    <Heading>Family members</Heading>
    <PersonRow
      name="Theo Walsh"
      displayName="Theo Walsh · Your child"
      note={`Basis: parent of a minor · ends ${formatExampleAccessEnd(today)}`}
    />
    <div>
      <StatusTag text="Manage family care" isHighlighted />
    </div>
  </Drawing>
);
