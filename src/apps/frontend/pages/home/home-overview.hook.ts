import type { Appointment } from "@medplum/fhirtypes";
import { useCallback, useEffect } from "react";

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
  useRecordOwner,
  useRecordSourceAnswers,
  useSettledStatus,
} from "../../hooks";
import type { Fact, Nullable } from "../../types";
import {
  describeActiveCarePlans,
  describeCount,
  describeLoading,
  describeLoadStatus,
  formatVisitStart,
  summarizeCarePlan,
} from "../../utilities";
import { OVERVIEW_FACT_LABEL, OVERVIEW_NAME } from "./home-overview-text";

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
    hasFailed: carePlan.activeCarePlanCountError !== null,
    isLoading: carePlan.isActiveCarePlanCountLoading,
    value: describeActiveCarePlans(carePlan.activeCarePlanCount),
  },
  availableSources: {
    hasFailed: sourceCountAnswer.hasFailed,
    isLoading: sourceCountAnswer.isLoading,
    value: describeCount(sourceCountAnswer.sourceCount, SOURCE_COUNT_WORDS),
  },
  nextVisit: {
    hasFailed: appointment.nextAppointmentError !== null,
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
    lastReceived: lastReceivedAnswer.lastReceived,
  },
  currentCare: {
    carePlans: (carePlan.carePlanPreview ?? []).map((plan) =>
      summarizeCarePlan(plan, recordSource.recordSourceNames),
    ),
    hasFailed:
      carePlan.carePlanPreviewError !== null &&
      !carePlan.hasCarePlanPreviewAnswer,
    isLoading: carePlan.isCarePlanPreviewLoading,
  },
});

const findOverviewError = ({
  appointment,
  carePlan,
  recordSource,
}: HomeReads) =>
  carePlan.activeCarePlanCountError ??
  recordSource.recordSourceNamesError ??
  appointment.nextAppointmentError ??
  carePlan.carePlanPreviewError ??
  recordSource.lastReceivedError;

const useOverviewStatus = (
  reads: HomeReads,
  { activeCarePlans, availableSources, nextVisit }: HomeFacts,
): string => {
  const { appointment, carePlan, recordSource, sourceCountAnswer } = reads;
  return useSettledStatus(
    describeLoadStatus({
      areaName: OVERVIEW_NAME,
      hasOtherParts: false,
      isErrorShown: findOverviewError(reads) !== null,
      parts: [
        {
          hasFailed: activeCarePlans.hasFailed,
          isAwaitingAnswer: carePlan.isActiveCarePlanCountRequesting,
          title: OVERVIEW_FACT_LABEL.ACTIVE_CARE_PLANS,
        },
        {
          hasFailed: availableSources.hasFailed,
          isAwaitingAnswer: sourceCountAnswer.isRequesting,
          isOutdated:
            recordSource.recordSourceNamesError !== null &&
            !availableSources.hasFailed,
          title: OVERVIEW_FACT_LABEL.AVAILABLE_SOURCES,
        },
        {
          hasFailed: nextVisit.hasFailed,
          isAwaitingAnswer: appointment.isNextAppointmentRequesting,
          title: OVERVIEW_FACT_LABEL.NEXT_VISIT,
        },
      ],
    }),
    describeLoading(OVERVIEW_NAME),
  );
};

const useHomeOverview = () => {
  const { patientReference } = useRecordOwner();
  const appointment = useAppointmentContext();
  const carePlan = useCarePlanContext();
  const recordSource = useRecordSourceContext();
  const recordSourceAnswers = useRecordSourceAnswers();
  const { countActiveCarePlans, listCarePlanPreview } = carePlan;
  const { getNextAppointment } = appointment;
  const { findLastReceived, listRecordSourceNames } = recordSource;

  const loadOverview = useCallback(async () => {
    await Promise.allSettled([
      countActiveCarePlans(patientReference),
      getNextAppointment(patientReference),
      listRecordSourceNames({ patientReference }),
      listCarePlanPreview({ patientReference }),
      findLastReceived({ patientReference }),
    ]);
  }, [
    countActiveCarePlans,
    findLastReceived,
    getNextAppointment,
    listCarePlanPreview,
    listRecordSourceNames,
    patientReference,
  ]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const reads: HomeReads = {
    appointment,
    carePlan,
    recordSource,
    ...recordSourceAnswers,
  };
  const facts = describeFacts(reads);
  const status = useOverviewStatus(reads, facts);

  return {
    ...describeSections(reads),
    loadOverview,
    overview: { ...facts, status },
    overviewErrorMessage: findOverviewError(reads)?.message,
  };
};

export default useHomeOverview;
