import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import { Card } from "baseui/card";
import { ORIENTATION, Tab, Tabs } from "baseui/tabs-motion";
import { useState, type FC } from "react";

import type { TourDrawingProperties } from "./drawing-parts";
import LandingIcon, { type LandingIconName } from "./landing-icon";
import { landingTheme } from "./landing-theme";
import usePageTour from "./page-tour.hook";
import useTabListEnds from "./tab-list-ends.hook";
import { CarePlansDrawing, PeopleAndAccessDrawing } from "./tour-care-pages";
import {
  AppointmentsDrawing,
  HealthProfileDrawing,
  HomeDrawing,
} from "./tour-first-pages";
import {
  HealthRecordsDrawing,
  MedicationsDrawing,
  TestResultsDrawing,
} from "./tour-later-pages";
import useWideLayout from "./wide-layout.hook";

const TOUR_IDENTIFIER = "tour";

interface TourPage {
  name: string;
  icon: LandingIconName;
  line: string;
  drawing: FC<TourDrawingProperties>;
}

const TOUR_PAGES: TourPage[] = [
  {
    name: "Home",
    icon: "spark",
    line: "Your next visit, your ongoing plans, where your records come from, and when they last arrived.",
    drawing: HomeDrawing,
  },
  {
    name: "Health profile",
    icon: "user",
    line: "A summary of your health, and any other names your clinics recorded you under.",
    drawing: HealthProfileDrawing,
  },
  {
    name: "Appointments",
    icon: "calendar",
    line: "Upcoming and past visits, with each clinic's address and how to prepare.",
    drawing: AppointmentsDrawing,
  },
  {
    name: "Medications",
    icon: "pill",
    line: "Your prescriptions, each with the clinic and the clinician that sent it.",
    drawing: MedicationsDrawing,
  },
  {
    name: "Test results",
    icon: "flask",
    line: "Each result beside its source's reference range, with its flag.",
    drawing: TestResultsDrawing,
  },
  {
    name: "Health records",
    icon: "folder",
    line: "Conditions, allergies, procedures, immunizations, measurements, family history and devices, newest first or by kind.",
    drawing: HealthRecordsDrawing,
  },
  {
    name: "Care plans",
    icon: "clipboard",
    line: "Current and past plans, your goals, referrals and orders, and your care teams.",
    drawing: CarePlansDrawing,
  },
  {
    name: "People & access",
    icon: "users",
    line: "The account owner, the patient and the people helping with care, each kept separate with their own access.",
    drawing: PeopleAndAccessDrawing,
  },
];

const WindowDots: FC = () => (
  <svg width="42" height="10" viewBox="0 0 42 10" aria-hidden="true">
    {[5, 21, 37].map((centerX) => (
      <circle
        key={centerX}
        cx={centerX}
        cy="5"
        r="5"
        fill={landingTheme.colors.borderOpaque}
      />
    ))}
  </svg>
);

const TourStage: FC<{ page: TourPage; today: Date }> = ({ page, today }) => (
  <Block minWidth="0" tabIndex={0} data-testid="tour-stage">
    <Card>
      <Block
        display="flex"
        alignItems="center"
        gridGap="landingSpace10"
        marginBottom="landingSpace12"
      >
        <WindowDots />
        <Block as="b" font="landingFrameTitle">
          {page.name}
        </Block>
        <Block
          as="span"
          display={["none", "block"]}
          marginLeft="auto"
          font="landingFrameNote"
          color="contentSecondary"
        >
          Eleanor Walsh · example data
        </Block>
      </Block>
      <Block
        minHeight={["0", "landingFrameMinimum"]}
        backgroundColor="backgroundSecondary"
        paddingTop="landingSpace24"
        paddingBottom="landingSpace24"
        marginTop="landingSpace12"
      >
        <page.drawing today={today} />
      </Block>
    </Card>
    <Block
      as="p"
      font="landingStageLine"
      color="contentSecondary"
      maxWidth="landingStageLineWidth"
      marginTop="landingSpace18"
      marginBottom="0"
    >
      <Block as="b" font="landingStageLineName" color="contentPrimary">
        {page.name}.
      </Block>{" "}
      {page.line}
    </Block>
  </Block>
);

const TourTabTitle: FC<{
  name: string;
  icon: LandingIconName;
  isWideLayout: boolean;
}> = ({ icon, isWideLayout, name }) => (
  <Block
    as="span"
    display="grid"
    gridTemplateColumns="max-content max-content"
    alignItems="center"
    gridColumnGap="landingSpace10"
    width={isWideLayout ? "landingTourTabs" : "auto"}
  >
    <LandingIcon name={icon} size={18} />
    {name}
  </Block>
);

const PageTour: FC = () => {
  const isWideLayout = useWideLayout("medium");
  const [today] = useState(() => new Date());
  const {
    activeIndex,
    choosePage,
    holdTour,
    isHeld,
    isMotionAllowed,
    observeTabList,
    pauseWhileHovered,
    resumeAfterHover,
    toggleTour,
  } = usePageTour(TOUR_PAGES.length, !isWideLayout);

  const { jumpToEnd } = useTabListEnds(
    TOUR_IDENTIFIER,
    TOUR_PAGES.length,
    choosePage,
  );

  return (
    <>
      {isMotionAllowed && (
        <Block marginBottom="landingSpace16">
          <Button
            type="button"
            kind={KIND.secondary}
            size={SIZE.compact}
            onClick={toggleTour}
            data-testid="tour-pause"
          >
            {isHeld ? "Play tour" : "Pause tour"}
          </Button>
        </Block>
      )}
      <Block
        onMouseEnter={pauseWhileHovered}
        onMouseLeave={resumeAfterHover}
        onFocus={holdTour}
        data-testid="page-tour"
      >
        <Tabs
          uid={TOUR_IDENTIFIER}
          activeKey={String(activeIndex)}
          onChange={({ activeKey }) => choosePage(Number(activeKey))}
          orientation={
            isWideLayout ? ORIENTATION.vertical : ORIENTATION.horizontal
          }
          activateOnFocus
          overrides={{
            TabList: {
              props: {
                "aria-label": "Pages in the portal",
                onKeyDown: jumpToEnd,
                ref: observeTabList,
              },
            },
          }}
        >
          {TOUR_PAGES.map((page, index) => (
            <Tab
              key={String(index)}
              title={
                <TourTabTitle
                  name={page.name}
                  icon={page.icon}
                  isWideLayout={isWideLayout}
                />
              }
              overrides={{
                TabPanel: {
                  props:
                    index === activeIndex
                      ? { "data-testid": "tour-panel" }
                      : {},
                },
              }}
            >
              <TourStage page={page} today={today} />
            </Tab>
          ))}
        </Tabs>
      </Block>
    </>
  );
};

export default PageTour;
