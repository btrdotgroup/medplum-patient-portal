import { styled, withStyle } from "baseui";
import { Button } from "baseui/button";
import { useState, type FC } from "react";

import { RouterLink } from "../../components";
import constant from "../../constants";
import routes from "../../constants/routes";
import { formatRecordDateTime } from "../../utilities";
import {
  Avatar,
  BigTitle,
  Byline,
  Card,
  CardHeader,
  Drawing,
  DrawingStack,
  Kicker,
  ListRow,
  MutedText,
  RowNote,
  Strong,
  VisitTime,
} from "./drawing-styles";
import LandingIcon from "./landing-icon";
import { EXAMPLE_SOURCES, findExampleVisitStart } from "./landing-content";
import { buttonStates, corners, padding } from "./landing-styles";
import { color, media, size, text } from "./landing-theme";
import SourceBadge from "./source-badge";
import { StatusTag } from "./tour-marks";

const HomeGrid = withStyle(Drawing, {
  display: "grid",
  gridTemplateColumns: "1.4fr 1fr 1fr",
  gap: "12px",
  [media.phone]: { gridTemplateColumns: "1fr 1fr" },
});

const NextVisitCard = withStyle(Card, {
  gridRow: "span 2",
  [media.phone]: { gridColumn: "1 / -1", gridRow: "auto" },
});

const SourcesCard = withStyle(Card, {
  gridColumn: "2 / 4",
  [media.phone]: { gridColumn: "1 / -1" },
});

const VisitReason = styled("p", {
  marginTop: "8px",
  marginBottom: 0,
  paddingTop: "10px",
  borderTop: `${size.hairline} solid ${color.gray200}`,
  ...text.drawingText,
  color: color.secondary,
});

const VisitReasonLabel = styled("b", {
  ...text.drawingText,
  fontWeight: 600,
  color: color.ink,
});

const Count = styled<"b", { $isSmall?: boolean }>(
  "b",
  ({ $isSmall = false }) => ({
    ...text.drawingNumber,
    ...($isSmall ? { fontSize: "20px", lineHeight: 1.3 } : {}),
  }),
);

const Badges = styled("span", {
  display: "flex",
  flexWrap: "wrap",
  gap: "6px",
});

const ProfileOwnerCard = withStyle(Card, {
  gridTemplateColumns: "auto 1fr",
  alignItems: "center",
  gap: "14px",
});

const BlockMutedText = withStyle(MutedText, { display: "block" });

const ProfileGrid = styled("div", {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: "12px",
  [media.phone]: { gridTemplateColumns: "1fr" },
});

const ProfileRow = styled("p", {
  marginTop: 0,
  marginBottom: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "4px 8px",
  ...text.drawingStrong,
  fontWeight: 400,
  ...padding("6px", "0"),
  borderTop: `${size.hairline} solid ${color.gray100}`,
});

const AppointmentsGrid = withStyle(Drawing, {
  display: "grid",
  gridTemplateColumns: "1.5fr 1fr",
  gap: "12px",
  alignItems: "start",
  [media.phone]: { gridTemplateColumns: "1fr" },
});

const VisitDetail = styled("p", {
  marginTop: "4px",
  marginBottom: 0,
  display: "grid",
  gridTemplateColumns: "18px 1fr",
  gap: "8px",
  ...text.drawingText,
  color: color.secondary,
});

const VisitDetailIcon = styled("span", { marginTop: "3px" });

const VisitDetailLabel = styled("b", {
  display: "block",
  ...text.drawingText,
  fontWeight: 600,
  color: color.ink,
});

const PastVisits = styled("div", { display: "grid", gap: "8px" });

const BOOK_APPOINTMENT_OVERRIDES = {
  BaseButton: {
    props: { $as: RouterLink },
    style: {
      gridColumn: "1 / -1",
      justifySelf: "start",
      gap: "8px",
      minHeight: "44px",
      marginTop: "16px",
      ...padding("0", "18px"),
      ...corners(size.radius),
      color: color.white,
      textDecoration: "none",
      ...text.drawingButton,
      lineHeight: 1,
      ...buttonStates({ fill: color.ink, hover: color.inkHover }),
    },
  },
};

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

export const HomeDrawing: FC = () => {
  const visitStart = useExampleVisitStart();
  return (
    <HomeGrid>
      <NextVisitCard>
        <Kicker>
          <LandingIcon name="calendar" size={15} /> Next visit
        </Kicker>
        <BigTitle>Care review</BigTitle>
        <VisitTime data-testid="tour-home-next-visit">
          {formatHomeVisit(visitStart)}
        </VisitTime>
        <Byline>
          Dr. Mira Chen · <SourceBadge source="Oak Dermatology" />
        </Byline>
        <VisitReason>
          <VisitReasonLabel>Why:</VisitReasonLabel> the follow-up review
          recorded in her eczema care plan.
        </VisitReason>
      </NextVisitCard>
      <Card>
        <Kicker>Ongoing plans</Kicker>
        <Count>1</Count>
        <MutedText>Eczema care</MutedText>
      </Card>
      <Card>
        <Kicker>Last received</Kicker>
        <Count $isSmall>Oct 29, 2026</Count>
      </Card>
      <SourcesCard>
        <Kicker>4 sources</Kicker>
        <Badges>
          {EXAMPLE_SOURCES.map((source) => (
            <SourceBadge key={source} source={source} />
          ))}
        </Badges>
      </SourcesCard>
    </HomeGrid>
  );
};

export const HEALTH_PROFILE_DRAWING = (
  <DrawingStack data-testid="tour-health-profile">
    <ProfileOwnerCard>
      <Avatar>EW</Avatar>
      <div>
        <Strong>Eleanor Walsh</Strong>
        <BlockMutedText>Her own record · 4 sources</BlockMutedText>
      </div>
    </ProfileOwnerCard>
    <ProfileGrid>
      <Card>
        <Kicker>Current treatment</Kicker>
        <ProfileRow>
          1 ongoing plan <StatusTag text="Eczema care" isHighlighted />
        </ProfileRow>
      </Card>
      <Card>
        <Kicker>Medications</Kicker>
        <ProfileRow>
          <Strong>2 active prescriptions</Strong>
        </ProfileRow>
      </Card>
      <Card>
        <Kicker>Allergies</Kicker>
        <ProfileRow>
          Penicillin <StatusTag text="Verification unconfirmed" />
        </ProfileRow>
        <ProfileRow>Grass pollen</ProfileRow>
      </Card>
    </ProfileGrid>
  </DrawingStack>
);

export const AppointmentsDrawing: FC = () => {
  const visitStart = useExampleVisitStart();
  return (
    <AppointmentsGrid>
      <Card>
        <CardHeader>
          <BigTitle>Care review</BigTitle>
          <StatusTag text="Scheduled" isHighlighted />
        </CardHeader>
        <VisitTime data-testid="tour-appointments-next-visit">
          {formatRecordDateTime(visitStart.toISOString())}
        </VisitTime>
        <Byline>
          Dr. Mira Chen · <SourceBadge source="Oak Dermatology" />
        </Byline>
        <VisitDetail>
          <VisitDetailIcon>
            <LandingIcon name="source" size={15} />
          </VisitDetailIcon>
          <span>
            <VisitDetailLabel>Address</VisitDetailLabel> 120 Example Lane,
            Austin, TX
          </span>
        </VisitDetail>
        <VisitDetail>
          <VisitDetailIcon>
            <LandingIcon name="check" size={15} />
          </VisitDetailIcon>
          <span>
            <VisitDetailLabel>How to prepare</VisitDetailLabel> Bring your
            medication list, insurance information, and questions.
          </span>
        </VisitDetail>
      </Card>
      <PastVisits>
        <Kicker>Past visits</Kicker>
        <ListRow>
          <span>
            Eczema visit<RowNote>Oct 20, 2026</RowNote>
          </span>
          <SourceBadge source="Oak Dermatology" />
        </ListRow>
        <ListRow>
          <span>
            Dental checkup<RowNote>Apr 8, 2025</RowNote>
          </span>
          <SourceBadge source="Maple Dental" />
        </ListRow>
      </PastVisits>
      <Button
        href={routes.SIGN_IN}
        overrides={BOOK_APPOINTMENT_OVERRIDES}
        data-testid="tour-book-appointment"
      >
        <LandingIcon name="plus" size={16} /> Book appointment
      </Button>
    </AppointmentsGrid>
  );
};
