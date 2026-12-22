import { useCallback, useEffect } from "react";

import {
  useAllergyIntoleranceContext,
  useCarePlanContext,
  useMedicationRequestContext,
} from "../../contexts";
import { useRecordOwner } from "../../hooks";
import type { AsynchronousOperationError, Fact, Nullable } from "../../types";
import { describeActiveCarePlans } from "../../utilities";
import {
  AT_A_GLANCE_TITLE,
  describeActiveAllergies,
  describeActivePrescriptions,
  describeSectionStatus,
  GLANCE_ROW_TITLE,
} from "./health-profile-text";
import useRecordSourceFacts from "./record-source-facts.hook";
import useSettledStatus from "./settled-status.hook";

type RowLoad = (patientReference: string) => Promise<unknown>;

interface HealthProfileRow {
  error: Nullable<AsynchronousOperationError>;
  isLoading: boolean;
  isRequesting?: boolean;
  load: RowLoad;
  title: string;
  value: string;
}

const hasFailed = ({ error }: Pick<HealthProfileRow, "error">) =>
  error !== null;

const toFact = (row: HealthProfileRow): Fact => ({
  hasFailed: hasFailed(row),
  isLoading: row.isLoading,
  value: row.value,
});

const toGlanceRowState = (row: HealthProfileRow) => ({
  hasFailed: hasFailed(row),
  isAwaitingAnswer: row.isLoading || Boolean(row.isRequesting),
  title: row.title,
});

const useActiveCarePlanRow = (): HealthProfileRow => {
  const {
    activeCarePlanCount,
    activeCarePlanCountError,
    countActiveCarePlans,
    isActiveCarePlanCountLoading,
    isActiveCarePlanCountRequesting,
  } = useCarePlanContext();
  return {
    error: activeCarePlanCountError,
    isLoading: isActiveCarePlanCountLoading,
    isRequesting: isActiveCarePlanCountRequesting,
    load: countActiveCarePlans,
    title: GLANCE_ROW_TITLE.CURRENT_TREATMENT,
    value: describeActiveCarePlans(activeCarePlanCount),
  };
};

const useActivePrescriptionRow = (): HealthProfileRow => {
  const {
    activePrescriptionCount,
    activePrescriptionCountError,
    countActivePrescriptions,
    isActivePrescriptionCountLoading,
  } = useMedicationRequestContext();
  return {
    error: activePrescriptionCountError,
    isLoading: isActivePrescriptionCountLoading,
    load: countActivePrescriptions,
    title: GLANCE_ROW_TITLE.MEDICATIONS,
    value: describeActivePrescriptions(activePrescriptionCount),
  };
};

const useActiveAllergyRow = (): HealthProfileRow => {
  const {
    activeAllergyIntolerancePreview,
    activeAllergyIntolerancePreviewError,
    isActiveAllergyIntolerancePreviewLoading,
    previewActiveAllergyIntolerances,
  } = useAllergyIntoleranceContext();
  return {
    error: activeAllergyIntolerancePreviewError,
    isLoading: isActiveAllergyIntolerancePreviewLoading,
    load: previewActiveAllergyIntolerances,
    title: GLANCE_ROW_TITLE.ALLERGIES,
    value: describeActiveAllergies(activeAllergyIntolerancePreview),
  };
};

const useLoadRows = () => {
  const { patientReference } = useRecordOwner();
  return useCallback(
    async (loads: RowLoad[]) => {
      await Promise.allSettled(loads.map((load) => load(patientReference)));
    },
    [patientReference],
  );
};

const useHealthProfile = () => {
  const activeCarePlans = useActiveCarePlanRow();
  const activePrescriptions = useActivePrescriptionRow();
  const activeAllergies = useActiveAllergyRow();
  const { recordSourceRequests, ...aboutFacts } = useRecordSourceFacts();
  const loadRows = useLoadRows();

  useEffect(() => {
    void loadRows([
      activeCarePlans.load,
      activePrescriptions.load,
      activeAllergies.load,
    ]);
  }, [
    activeAllergies.load,
    activeCarePlans.load,
    activePrescriptions.load,
    loadRows,
  ]);

  const rows = [activeCarePlans, activePrescriptions, activeAllergies];
  const failedRequests = [
    ...rows.map(({ error, load }) => ({
      error,
      retry: () => loadRows([load]),
    })),
    ...recordSourceRequests,
  ].filter(hasFailed);
  const atAGlanceStatus = useSettledStatus(
    describeSectionStatus({
      hasOtherRows: false,
      rows: rows.map(toGlanceRowState),
      sectionTitle: AT_A_GLANCE_TITLE,
    }),
  );

  return {
    ...aboutFacts,
    activeAllergies: toFact(activeAllergies),
    activeCarePlans: toFact(activeCarePlans),
    activePrescriptions: toFact(activePrescriptions),
    atAGlanceStatus,
    healthProfileErrorMessage: failedRequests[0]?.error?.message,
    retryFailedRequests: () =>
      Promise.all(failedRequests.map(({ retry }) => retry())),
  };
};

export default useHealthProfile;
