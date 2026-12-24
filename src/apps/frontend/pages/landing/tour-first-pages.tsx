import { Block } from "baseui/block";
import { Button } from "baseui/button";
import { StyledDivider } from "baseui/divider";
import type { FC, PropsWithChildren, ReactNode } from "react";

import { RouterLink } from "../../components";
import routes from "../../constants/routes";
import { formatRecordDateTime, formatVisitStart } from "../../utilities";
import {
  BigTitle,
  Byline,
  CardHeader,
  Drawing,
  DrawingAvatar,
  DrawingCard,
  Kicker,
  MutedText,
  ProfileRow,
  RowList,
  StatusTag,
  Strong,
  type TourDrawingProperties,
  VisitTime,
} from "./drawing-parts";
import {
  EXAMPLE_DATA_DAY,
  EXAMPLE_SOURCES,
  findExampleVisitStart,
  formatExampleDay,
} from "./landing-content";
import LandingIcon from "./landing-icon";
import SourceBadge from "./source-badge";

const Count: FC<PropsWithChildren<{ isSmall?: boolean }>> = ({
  children,
  isSmall = false,
}) => (
  <Block
    as="b"
    font={isSmall ? "landingDrawingNumberSmall" : "landingDrawingNumber"}
  >
    {children}
  </Block>
);

const LabeledLine: FC<{ label: string; children: ReactNode }> = ({
  children,
  label,
}) => (
  <Block as="span" font="landingDrawingText" color="contentSecondary">
    <Block as="b" font="landingDrawingTextStrong" color="contentPrimary">
      {label}
    </Block>{" "}
    {children}
  </Block>
);

const VisitDetail: FC<{
  icon: ReactNode;
  label: string;
  children: ReactNode;
}> = ({ children, icon, label }) => (
  <Block
    as="p"
    display="grid"
    gridTemplateColumns="max-content minmax(0, 1fr)"
    gridColumnGap="landingSpace8"
    margin="0"
    marginTop="landingSpace4"
    font="landingDrawingText"
    color="contentSecondary"
  >
    <Block as="span" paddingTop="landingSpace2">
      {icon}
    </Block>
    <span>
      <Block
        as="b"
        display="block"
        font="landingDrawingTextStrong"
        color="contentPrimary"
      >
        {label}
      </Block>
      {children}
    </span>
  </Block>
);

export const HomeDrawing: FC<TourDrawingProperties> = ({ today }) => {
  const visitStart = findExampleVisitStart(today);
  return (
    <Drawing
      columns={[
        "repeat(2, minmax(0, 1fr))",
        "minmax(0, 1.4fr) repeat(2, minmax(0, 1fr))",
      ]}
    >
      <DrawingCard gridColumn={["1 / -1", "auto"]} gridRow={["auto", "span 2"]}>
        <Kicker icon={<LandingIcon name="calendar" size={15} />}>
          Next visit
        </Kicker>
        <BigTitle>Care review</BigTitle>
        <VisitTime testIdentifier="tour-home-next-visit">
          {formatVisitStart(visitStart, today)}
        </VisitTime>
        <Byline>
          Dr. Mira Chen · <SourceBadge source="Oak Dermatology" />
        </Byline>
        <Block as={StyledDivider} margin="0" />
        <LabeledLine label="Why:">
          the follow-up review recorded in her eczema care plan.
        </LabeledLine>
      </DrawingCard>
      <DrawingCard>
        <Kicker>Ongoing plans</Kicker>
        <Count>1</Count>
        <MutedText>Eczema care</MutedText>
      </DrawingCard>
      <DrawingCard testIdentifier="tour-home-last-received">
        <Kicker>Last received</Kicker>
        <Count isSmall>{formatExampleDay(EXAMPLE_DATA_DAY, today)}</Count>
      </DrawingCard>
      <DrawingCard gridColumn={["1 / -1", "2 / 4"]}>
        <Kicker>4 sources</Kicker>
        <Block display="flex" flexWrap gridGap="landingSpace6">
          {EXAMPLE_SOURCES.map((source) => (
            <SourceBadge key={source} source={source} />
          ))}
        </Block>
      </DrawingCard>
    </Drawing>
  );
};

export const HealthProfileDrawing: FC = () => (
  <Drawing testIdentifier="tour-health-profile">
    <DrawingCard>
      <Block
        display="grid"
        gridTemplateColumns="max-content minmax(0, 1fr)"
        alignItems="center"
        gridColumnGap="landingSpace14"
      >
        <DrawingAvatar name="Eleanor Walsh" />
        <div>
          <Strong>Eleanor Walsh</Strong>
          <MutedText isBlock>Her own record · 4 sources</MutedText>
        </div>
      </Block>
    </DrawingCard>
    <Block
      display="grid"
      gridTemplateColumns={["minmax(0, 1fr)", "repeat(3, minmax(0, 1fr))"]}
      gridGap="landingSpace12"
    >
      <DrawingCard>
        <Kicker>Current treatment</Kicker>
        <ProfileRow>
          1 ongoing plan <StatusTag text="Eczema care" isHighlighted />
        </ProfileRow>
      </DrawingCard>
      <DrawingCard>
        <Kicker>Medications</Kicker>
        <ProfileRow>
          <Strong>2 active prescriptions</Strong>
        </ProfileRow>
      </DrawingCard>
      <DrawingCard>
        <Kicker>Allergies</Kicker>
        <ProfileRow>
          Penicillin <StatusTag text="Verification unconfirmed" />
        </ProfileRow>
        <ProfileRow>Grass pollen</ProfileRow>
      </DrawingCard>
    </Block>
  </Drawing>
);

export const AppointmentsDrawing: FC<TourDrawingProperties> = ({ today }) => {
  const visitStart = findExampleVisitStart(today);
  return (
    <Drawing
      columns={["minmax(0, 1fr)", "minmax(0, 1.5fr) minmax(0, 1fr)"]}
      alignItems="start"
    >
      <DrawingCard>
        <CardHeader>
          <BigTitle>Care review</BigTitle>
          <StatusTag text="Scheduled" isHighlighted />
        </CardHeader>
        <VisitTime testIdentifier="tour-appointments-next-visit">
          {formatRecordDateTime(visitStart.toISOString())}
        </VisitTime>
        <Byline>
          Dr. Mira Chen · <SourceBadge source="Oak Dermatology" />
        </Byline>
        <VisitDetail
          icon={<LandingIcon name="source" size={15} />}
          label="Address"
        >
          120 Example Lane, Austin, TX
        </VisitDetail>
        <VisitDetail
          icon={<LandingIcon name="check" size={15} />}
          label="How to prepare"
        >
          Bring your medication list, insurance information, and questions.
        </VisitDetail>
      </DrawingCard>
      <Block display="grid" gridGap="landingSpace8">
        <Kicker>Past visits</Kicker>
        <RowList
          rows={[
            {
              title: "Eczema visit",
              note: formatExampleDay("2026-10-20", today),
              end: <SourceBadge source="Oak Dermatology" />,
            },
            {
              title: "Dental checkup",
              note: formatExampleDay("2025-04-08", today),
              end: <SourceBadge source="Maple Dental" />,
            },
          ]}
        />
      </Block>
      <Block gridColumn="1 / -1" marginTop="landingSpace16">
        <Button
          href={routes.SIGN_IN}
          startEnhancer={<LandingIcon name="plus" size={16} />}
          overrides={{ BaseButton: { props: { $as: RouterLink } } }}
          data-testid="tour-book-appointment"
        >
          Book appointment
        </Button>
      </Block>
    </Drawing>
  );
};
