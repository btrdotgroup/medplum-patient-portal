import { Block } from "baseui/block";
import { Button } from "baseui/button";
import { StyledDivider } from "baseui/divider";
import {
  useState,
  type FC,
  type PropsWithChildren,
  type ReactNode,
} from "react";

import { RouterLink } from "../../components";
import constant from "../../constants";
import routes from "../../constants/routes";
import { formatRecordDateTime } from "../../utilities";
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
  VisitTime,
} from "./drawing-parts";
import LandingIcon from "./landing-icon";
import { EXAMPLE_SOURCES, findExampleVisitStart } from "./landing-content";
import SourceBadge from "./source-badge";

const formatHomeVisit = (start: Date) =>
  `${start.toLocaleDateString(constant.LOCALE, {
    month: "short",
    day: "numeric",
  })} · ${start.toLocaleTimeString(constant.LOCALE, {
    hour: "numeric",
    minute: "2-digit",
  })}`;

const useExampleVisitStart = () => {
  const [visitStart] = useState(() => findExampleVisitStart(new Date()));
  return visitStart;
};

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

export const HomeDrawing: FC = () => {
  const visitStart = useExampleVisitStart();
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
          {formatHomeVisit(visitStart)}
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
      <DrawingCard>
        <Kicker>Last received</Kicker>
        <Count isSmall>Oct 29, 2026</Count>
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

export const HEALTH_PROFILE_DRAWING = (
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

export const AppointmentsDrawing: FC = () => {
  const visitStart = useExampleVisitStart();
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
              note: "Oct 20, 2026",
              end: <SourceBadge source="Oak Dermatology" />,
            },
            {
              title: "Dental checkup",
              note: "Apr 8, 2025",
              end: <SourceBadge source="Maple Dental" />,
            },
          ]}
        />
      </Block>
      <Block gridColumn="1 / -1" marginTop="landingSpace16">
        <Button
          href={routes.SIGN_IN}
          startEnhancer={<LandingIcon name="plus" size={16} />}
          overrides={{
            BaseButton: {
              props: {
                $as: RouterLink,
                "data-testid": "tour-book-appointment",
              },
            },
          }}
        >
          Book appointment
        </Button>
      </Block>
    </Drawing>
  );
};
