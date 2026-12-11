import { styled } from "baseui";
import { Button } from "baseui/button";
import type { FC, ReactNode } from "react";

import LandingIcon, { type LandingIconName } from "./landing-icon";
import { FADE, TICK } from "./landing-motion";
import {
  centered,
  corners,
  focusRing,
  landingButton,
  padding,
} from "./landing-styles";
import { color, media, motion, size, text } from "./landing-theme";
import usePageTour from "./page-tour.hook";
import useTabListKeyboard from "./tab-list-keyboard.hook";
import {
  CARE_PLANS_DRAWING,
  PEOPLE_AND_ACCESS_DRAWING,
} from "./tour-care-pages";
import {
  AppointmentsDrawing,
  HEALTH_PROFILE_DRAWING,
  HomeDrawing,
} from "./tour-first-pages";
import {
  HEALTH_RECORDS_DRAWING,
  MEDICATIONS_DRAWING,
  TEST_RESULTS_DRAWING,
} from "./tour-later-pages";

interface TourPage {
  name: string;
  icon: LandingIconName;
  line: string;
  drawing: ReactNode;
}

const TOUR_PAGES: TourPage[] = [
  {
    name: "Home",
    icon: "spark",
    line: "Your next visit, your ongoing plans, where your records come from, and when they last arrived.",
    drawing: <HomeDrawing />,
  },
  {
    name: "Health profile",
    icon: "user",
    line: "A summary of your health, and any other names your clinics recorded you under.",
    drawing: HEALTH_PROFILE_DRAWING,
  },
  {
    name: "Appointments",
    icon: "calendar",
    line: "Upcoming and past visits, with each clinic's address and how to prepare.",
    drawing: <AppointmentsDrawing />,
  },
  {
    name: "Medications",
    icon: "pill",
    line: "Your prescriptions, each with the clinic and the clinician that sent it.",
    drawing: MEDICATIONS_DRAWING,
  },
  {
    name: "Test results",
    icon: "flask",
    line: "Each result beside its source's reference range, with its flag.",
    drawing: TEST_RESULTS_DRAWING,
  },
  {
    name: "Health records",
    icon: "folder",
    line: "Conditions, allergies, procedures, immunizations and measurements, newest first or by kind.",
    drawing: HEALTH_RECORDS_DRAWING,
  },
  {
    name: "Care plans",
    icon: "clipboard",
    line: "Current and past plans, your goals, referrals and orders, and your care teams.",
    drawing: CARE_PLANS_DRAWING,
  },
  {
    name: "People & access",
    icon: "users",
    line: "The account owner, the patient and the people helping with care, each kept separate with their own access.",
    drawing: PEOPLE_AND_ACCESS_DRAWING,
  },
];

const TourLayout = styled("div", {
  display: "grid",
  gridTemplateColumns: `${size.tourTabsWidth} minmax(0, 1fr)`,
  gap: "40px",
  alignItems: "start",
  [media.tablet]: { gridTemplateColumns: "minmax(0, 1fr)", gap: "20px" },
});

const PauseRow = styled("div", { marginBottom: "16px" });

const TabList = styled("div", {
  display: "grid",
  gap: "4px",
  [media.tablet]: {
    display: "flex",
    overflowX: "auto",
    gap: "6px",
    paddingBottom: "6px",
    scrollbarWidth: "thin",
  },
});

const Tab = styled<"button", { $isActive: boolean }>(
  "button",
  ({ $isActive }) => ({
    position: "relative",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    ...padding("12px", "14px"),
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderLeftWidth: 0,
    ...corners(size.radius),
    ...text.tab,
    textAlign: "left",
    cursor: "pointer",
    transition: `background ${motion.quick}, color ${motion.quick}`,
    backgroundColor: $isActive ? color.ink : "transparent",
    color: $isActive ? color.white : color.secondary,
    ":hover": $isActive
      ? {}
      : { backgroundColor: color.gray50, color: color.ink },
    ...focusRing(),
    [media.tablet]: {
      width: "auto",
      flex: "none",
      paddingTop: "8px",
      paddingBottom: "8px",
      paddingLeft: "8px",
      paddingRight: "12px",
      ...text.tabSmall,
    },
  }),
);

const TabIcon = styled<"span", { $isActive: boolean }>(
  "span",
  ({ $isActive }) => ({
    ...centered,
    flex: "none",
    width: size.tabIcon,
    height: size.tabIcon,
    ...corners(size.tabIconRadius),
    backgroundColor: $isActive ? color.inkHover : color.gray100,
    color: $isActive ? color.white : color.ink,
  }),
);

const Progress = styled("span", {
  position: "absolute",
  left: 0,
  bottom: 0,
  height: size.tick,
  width: "100%",
  backgroundColor: color.white,
  transformOrigin: "left",
  animationName: TICK,
  animationDuration: motion.tourStep,
  animationTimingFunction: "linear",
  animationFillMode: "both",
});

const Stage = styled("div", { minWidth: 0, ...focusRing() });

const Frame = styled("div", {
  backgroundColor: color.gray50,
  border: `${size.hairline} solid ${color.gray200}`,
  ...corners(size.frameRadius),
  paddingBottom: "28px",
  minHeight: size.frameMinimumHeight,
  overflow: "hidden",
  [media.motion]: {
    animationName: FADE,
    animationDuration: motion.fade,
    animationTimingFunction: "ease",
    animationFillMode: "both",
  },
  [media.phone]: { minHeight: 0 },
});

const FrameBar = styled("div", {
  display: "flex",
  alignItems: "center",
  gap: size.frameDotGap,
  ...padding("12px", "16px"),
  borderBottom: `${size.hairline} solid ${color.gray200}`,
  backgroundColor: color.white,
  marginBottom: "28px",
});

const FrameDot = styled("span", {
  width: size.dot,
  height: size.dot,
  ...corners("50%"),
  backgroundColor: color.gray200,
});

const FrameTitle = styled("b", { marginLeft: "10px", ...text.frameTitle });

const FrameNote = styled("em", {
  marginLeft: "auto",
  fontStyle: "normal",
  ...text.frameNote,
  color: color.secondary,
  [media.phone]: { display: "none" },
});

const StageLine = styled("p", {
  ...text.stageLine,
  textWrap: "pretty",
  marginTop: "18px",
  marginBottom: 0,
  color: color.secondary,
  maxWidth: size.stageLineWidth,
});

const StageLineName = styled("b", { color: color.ink });

const TourStage: FC<{ activeIndex: number }> = ({ activeIndex }) => {
  const { drawing, line, name } = TOUR_PAGES[activeIndex];
  return (
    <Stage
      role="tabpanel"
      id="tour-panel"
      data-testid="tour-panel"
      aria-labelledby={`tour-tab-${activeIndex}`}
      tabIndex={0}
    >
      <Frame key={activeIndex}>
        <FrameBar>
          <FrameDot />
          <FrameDot />
          <FrameDot />
          <FrameTitle>{name}</FrameTitle>
          <FrameNote>Eleanor Walsh · example data</FrameNote>
        </FrameBar>
        {drawing}
      </Frame>
      <StageLine>
        <StageLineName>{name}.</StageLineName> {line}
      </StageLine>
    </Stage>
  );
};

interface TourTabsProperties {
  activeIndex: number;
  isPlaying: boolean;
  choosePage: (index: number) => void;
  showNextPage: () => void;
}

const TourTabs: FC<TourTabsProperties> = ({
  activeIndex,
  choosePage,
  isPlaying,
  showNextPage,
}) => {
  const { moveByKey, referTab } = useTabListKeyboard(
    TOUR_PAGES.length,
    activeIndex,
    choosePage,
  );
  return (
    <TabList
      role="tablist"
      aria-label="Pages in the portal"
      aria-orientation="vertical"
      onKeyDown={moveByKey}
    >
      {TOUR_PAGES.map((page, index) => {
        const isActive = index === activeIndex;
        return (
          <Tab
            key={page.name}
            ref={referTab(index)}
            type="button"
            role="tab"
            id={`tour-tab-${index}`}
            aria-selected={isActive}
            aria-controls="tour-panel"
            tabIndex={isActive ? 0 : -1}
            $isActive={isActive}
            onClick={() => choosePage(index)}
          >
            <TabIcon $isActive={isActive}>
              <LandingIcon name={page.icon} size={18} />
            </TabIcon>
            {page.name}
            {isActive && isPlaying && (
              <Progress
                onAnimationEnd={showNextPage}
                data-testid="tour-progress"
              />
            )}
          </Tab>
        );
      })}
    </TabList>
  );
};

const PageTour: FC = () => {
  const {
    activeIndex,
    choosePage,
    holdTour,
    isHeld,
    isMotionAllowed,
    isPlaying,
    pauseWhileHovered,
    resumeAfterHover,
    showNextPage,
    toggleTour,
  } = usePageTour(TOUR_PAGES.length);
  return (
    <>
      {isMotionAllowed && (
        <PauseRow>
          <Button
            type="button"
            onClick={toggleTour}
            overrides={landingButton({ look: "secondary", isSmall: true })}
            data-testid="tour-pause"
          >
            {isHeld ? "Play tour" : "Pause tour"}
          </Button>
        </PauseRow>
      )}
      <TourLayout
        onMouseEnter={pauseWhileHovered}
        onMouseLeave={resumeAfterHover}
        onFocus={holdTour}
        data-testid="page-tour"
      >
        <TourTabs
          activeIndex={activeIndex}
          choosePage={choosePage}
          isPlaying={isPlaying}
          showNextPage={showNextPage}
        />
        <TourStage activeIndex={activeIndex} />
      </TourLayout>
    </>
  );
};

export default PageTour;
