import { styled, withStyle } from "baseui";

import {
  Avatar,
  BigTitle,
  Byline,
  Card,
  CardHeader,
  Drawing,
  DrawingStack,
  Strong,
} from "./drawing-styles";
import { corners, padding } from "./landing-styles";
import { color, media, size, text } from "./landing-theme";
import SourceBadge from "./source-badge";
import { StatusTag } from "./tour-marks";

const PlansGrid = withStyle(Drawing, {
  display: "grid",
  gridTemplateColumns: "1.4fr 1fr",
  gap: "12px",
  alignItems: "start",
  [media.phone]: { gridTemplateColumns: "1fr" },
});

const PlanDetails = styled("dl", {
  marginTop: "6px",
  marginBottom: 0,
  display: "grid",
  gap: 0,
});

const PlanDetail = styled("div", {
  display: "grid",
  gridTemplateColumns: `${size.labelRow} 1fr`,
  gap: "10px",
  ...padding("8px", "0"),
  borderTop: `${size.hairline} solid ${color.gray100}`,
  ...text.drawingText,
});

const PlanDetailName = styled("dt", { color: color.secondary });

const PlanDetailValue = styled<"dd", { $isMuted?: boolean }>(
  "dd",
  ({ $isMuted = false }) => ({
    marginLeft: 0,
    fontWeight: 600,
    color: $isMuted ? color.secondary : color.ink,
  }),
);

const PersonRow = withStyle(Card, {
  gridTemplateColumns: `${size.avatarRow} minmax(0, 1fr) auto`,
  gap: "14px",
  alignItems: "center",
  ...padding("14px", "16px"),
  [media.phone]: {
    gridTemplateColumns: `${size.avatarRowSmall} minmax(0, 1fr)`,
  },
});

const PersonName = withStyle(Strong, { display: "block", fontSize: "15px" });

const PersonNote = styled("span", {
  ...text.drawingKind,
  fontWeight: 400,
  lineHeight: 1.6,
  color: color.secondary,
});

const AccessLevel = styled("span", {
  ...text.drawingAccess,
  backgroundColor: color.gray100,
  ...corners(size.tabIconRadius),
  ...padding("4px", "10px"),
  whiteSpace: "nowrap",
  [media.phone]: { gridColumn: 2, justifySelf: "start" },
});

const FamilyHeading = styled("p", {
  marginTop: "6px",
  marginBottom: 0,
  fontWeight: 700,
  fontSize: "15px",
});

const ManageFamilyCare = styled("span", {
  justifySelf: "start",
  display: "inline-flex",
  alignItems: "center",
  minHeight: "40px",
  ...padding("0", "16px"),
  ...corners(size.radius),
  backgroundColor: color.ink,
  color: color.white,
  ...text.drawingButtonSmall,
});

interface CarePlan {
  title: string;
  status: string;
  when: string;
  source: string;
  details: { name: string; value: string }[];
}

const CARE_PLANS: CarePlan[] = [
  {
    title: "Eczema care",
    status: "Active",
    when: "Since Oct 20, 2026",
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
    when: "Apr 8, 2025",
    source: "Maple Dental",
    details: [
      { name: "Goal", value: "Floss once a day · met" },
      { name: "Care team", value: "Dr. Lena Park, dentist" },
    ],
  },
];

export const CARE_PLANS_DRAWING = (
  <PlansGrid>
    {CARE_PLANS.map((plan) => {
      const isPast = plan.status === "Completed";
      return (
        <Card key={plan.title} $isPast={isPast}>
          <CardHeader>
            {isPast ? (
              <Strong $isMuted>{plan.title}</Strong>
            ) : (
              <BigTitle>{plan.title}</BigTitle>
            )}
            <StatusTag text={plan.status} isHighlighted={!isPast} />
          </CardHeader>
          <Byline>
            {plan.when} · <SourceBadge source={plan.source} />
          </Byline>
          <PlanDetails>
            {plan.details.map((detail) => (
              <PlanDetail key={detail.name}>
                <PlanDetailName>{detail.name}</PlanDetailName>
                <PlanDetailValue $isMuted={isPast}>
                  {detail.value}
                </PlanDetailValue>
              </PlanDetail>
            ))}
          </PlanDetails>
        </Card>
      );
    })}
  </PlansGrid>
);

export const PEOPLE_AND_ACCESS_DRAWING = (
  <DrawingStack>
    <PersonRow>
      <Avatar $isSmall>EW</Avatar>
      <div>
        <PersonName>Eleanor Walsh</PersonName>
        <PersonNote>Account owner · access to your own record</PersonNote>
      </div>
      <AccessLevel>Full access</AccessLevel>
    </PersonRow>
    <FamilyHeading>Family members</FamilyHeading>
    <PersonRow>
      <Avatar $isSmall $isLight>
        TW
      </Avatar>
      <div>
        <PersonName>Theo Walsh · Your child</PersonName>
        <PersonNote>Basis: parent of a minor · ends May 28, 2037</PersonNote>
      </div>
      <AccessLevel>Full access</AccessLevel>
    </PersonRow>
    <ManageFamilyCare>Manage family care</ManageFamilyCare>
  </DrawingStack>
);
