import type { Appointment } from "@medplum/fhirtypes";
import type { RefObject } from "react";

import { RECORD_SOURCE_TEXT } from "../../constants/record-source-text";
import routes, {
  APPOINTMENTS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../../constants/routes";
import {
  useAppointmentContext,
  useCarePlanContext,
  useRecordSourceContext,
} from "../../contexts";
import {
  useRecordSourceAnswers,
  useRetryNotice,
  useSettledStatus,
} from "../../hooks";
import type { Fact, Nullable } from "../../types";
import {
  describeActiveCarePlans,
  describeCount,
  describeLoading,
  describeLoadStatus,
  describeReadFailure,
  formatVisitStart,
  summarizeCarePlan,
} from "../../utilities";
import { OVERVIEW_FACT_LABEL, OVERVIEW_NAME } from "./home-overview-text";
import useHomeRequests from "./home-requests.hook";

const SOURCE_COUNT_WORDS = {
  none: RECORD_SOURCE_TEXT.NO_SOURCES,
  plural: "sources",
  singular: "source",
};

const buildUpcomingVisitPath = (identifier: string): string => {
  const search = new URLSearchParams();
  search.set(ROUTE_SEARCH_PARAMETER.TAB, APPOINTMENTS_TAB.UPCOMING.key);
  search.set(ROUTE_SEARCH_PARAMETER.VISIT, identifier);
  return `${routes.APPOINTMENTS}?${search}`;
};

const describeNextVisit = (appointment: Nullable<Appointment>) =>
  appointment?.start
    ? formatVisitStart(new Date(appointment.start), new Date())
    : "None booked";

interface HomeReads extends ReturnType<typeof useRecordSourceAnswers> {
  appointment: ReturnType<typeof useAppointmentContext>;
  carePlan: ReturnType<typeof useCarePlanContext>;
  recordSource: ReturnType<typeof useRecordSourceContext>;
}

interface HomeFacts extends Record<
  "activeCarePlans" | "availableSources" | "nextVisit",
  Fact
> {
  nextVisitPath: Nullable<string>;
}

const describeFacts = ({
  appointment,
  carePlan,
  sourceCountAnswer,
}: HomeReads): HomeFacts => ({
  activeCarePlans: {
    ...describeReadFailure({
      error: carePlan.activeCarePlanCountError,
      hasAnswer: carePlan.hasActiveCarePlanCountAnswer,
    }),
    isLoading: carePlan.isActiveCarePlanCountLoading,
    value: describeActiveCarePlans(carePlan.activeCarePlanCount),
  },
  availableSources: {
    hasFailed: sourceCountAnswer.hasFailed,
    isLoading: sourceCountAnswer.isLoading,
    isOutdated: sourceCountAnswer.isOutdated,
    value: describeCount(sourceCountAnswer.sourceCount, SOURCE_COUNT_WORDS),
  },
  nextVisit: {
    ...describeReadFailure({
      error: appointment.nextAppointmentError,
      hasAnswer: appointment.hasNextAppointmentAnswer,
    }),
    isLoading: appointment.isNextAppointmentLoading,
    value: describeNextVisit(appointment.nextAppointment),
  },
  nextVisitPath: appointment.nextAppointment?.id
    ? buildUpcomingVisitPath(appointment.nextAppointment.id)
    : null,
});

const describeSections = ({
  carePlan,
  lastReceivedAnswer,
  recordSource,
}: HomeReads) => ({
  connectedRecords: {
    hasFailed: lastReceivedAnswer.hasFailed,
    isLoading: lastReceivedAnswer.isLoading,
    isOutdated: lastReceivedAnswer.isOutdated,
    lastReceived: lastReceivedAnswer.lastReceived,
  },
  currentCare: {
    carePlans: (carePlan.carePlanPreview ?? []).map((plan) =>
      summarizeCarePlan(plan, recordSource.recordSourceNames),
    ),
    ...describeReadFailure({
      error: carePlan.carePlanPreviewError,
      hasAnswer: carePlan.hasCarePlanPreviewAnswer,
    }),
    isLoading: carePlan.isCarePlanPreviewLoading,
  },
});

const hasLoaded = ({
  appointment,
  carePlan,
  sourceCountAnswer,
}: HomeReads): boolean =>
  ![
    appointment.isNextAppointmentLoading,
    carePlan.isActiveCarePlanCountLoading,
    carePlan.isCarePlanPreviewLoading,
    sourceCountAnswer.isLoading,
  ].includes(true);

const isRecordOnScreen = ({ appointment, carePlan }: HomeReads): boolean =>
  Boolean(
    appointment.nextAppointment ||
    carePlan.activeCarePlanCount ||
    carePlan.carePlanPreview?.length,
  );

const isRecordEmpty = (reads: HomeReads): boolean =>
  hasLoaded(reads) &&
  reads.recordSource.lastReceived === null &&
  reads.recordSource.hasRecords === false &&
  !isRecordOnScreen(reads);

const useOverviewStatus = (
  reads: HomeReads,
  { activeCarePlans, availableSources, nextVisit }: HomeFacts,
  isErrorShown: boolean,
): string => {
  const { appointment, carePlan, sourceCountAnswer } = reads;
  return useSettledStatus(
    describeLoadStatus({
      areaName: OVERVIEW_NAME,
      hasOtherParts: false,
      isErrorShown,
      parts: [
        {
          hasFailed: activeCarePlans.hasFailed,
          isAwaitingAnswer: carePlan.isActiveCarePlanCountRequesting,
          isOutdated: activeCarePlans.isOutdated,
          title: OVERVIEW_FACT_LABEL.ACTIVE_CARE_PLANS,
        },
        {
          hasFailed: availableSources.hasFailed,
          isAwaitingAnswer: sourceCountAnswer.isRequesting,
          isOutdated: availableSources.isOutdated,
          title: OVERVIEW_FACT_LABEL.AVAILABLE_SOURCES,
        },
        {
          hasFailed: nextVisit.hasFailed,
          isAwaitingAnswer: appointment.isNextAppointmentRequesting,
          isOutdated: nextVisit.isOutdated,
          title: OVERVIEW_FACT_LABEL.NEXT_VISIT,
        },
      ],
    }),
    describeLoading(OVERVIEW_NAME),
  );
};

const useHomeOverview = (headingReference: RefObject<HTMLHeadingElement>) => {
  const retryNotice = useRetryNotice({
    focusTargetReference: headingReference,
    requests: useHomeRequests(),
  });
  const reads: HomeReads = {
    appointment: useAppointmentContext(),
    carePlan: useCarePlanContext(),
    recordSource: useRecordSourceContext(),
    ...useRecordSourceAnswers(),
  };
  const facts = describeFacts(reads);
  const status = useOverviewStatus(
    reads,
    facts,
    retryNotice.message !== null && !retryNotice.isRetrying,
  );

  return {
    ...describeSections(reads),
    isRecordEmpty: retryNotice.message === null && isRecordEmpty(reads),
    overview: { ...facts, status },
    retryNotice,
  };
};

export default useHomeOverview;
