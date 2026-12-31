import { useCallback, useEffect } from "react";

import { RECORD_SOURCE_TEXT } from "../../constants/record-source-text";
import { useRecordSourceContext } from "../../contexts";
import {
  useRecordOwner,
  useRecordSourceAnswers,
  useRecordSourceNames,
  useSettledStatus,
} from "../../hooks";
import type { Fact, Nullable, RetryableRequest } from "../../types";
import { describeCount, formatRecordDate } from "../../utilities";
import { ABOUT_ROW_TITLE, describeSectionStatus } from "./health-profile-text";

const CLINICAL_SOURCE_COUNT_WORDS = {
  none: RECORD_SOURCE_TEXT.NO_SOURCES,
  plural: "available sources",
  singular: "available source",
};

const describeRecordFreshness = (lastReceived: Nullable<string>): string =>
  lastReceived
    ? `Last received ${formatRecordDate(lastReceived)}. ${RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE}`
    : RECORD_SOURCE_TEXT.NO_RECORDS_RECEIVED;

const useLastReceivedRequest = (patientReference: string): RetryableRequest => {
  const { findLastReceived, lastReceivedError } = useRecordSourceContext();

  const loadLastReceived = useCallback(async () => {
    await Promise.allSettled([findLastReceived({ patientReference })]);
  }, [findLastReceived, patientReference]);

  useEffect(() => {
    void loadLastReceived();
  }, [loadLastReceived]);

  return { error: lastReceivedError, retry: loadLastReceived };
};

const useAboutStatus = (): string => {
  const { aboutHeading } = useRecordOwner();
  const { lastReceivedAnswer, sourceCountAnswer } = useRecordSourceAnswers();
  const rows = [
    { answer: sourceCountAnswer, title: ABOUT_ROW_TITLE.CLINICAL_SOURCES },
    { answer: lastReceivedAnswer, title: ABOUT_ROW_TITLE.RECORD_FRESHNESS },
  ];

  return useSettledStatus(
    describeSectionStatus({
      hasOtherRows: true,
      rows: rows.map(
        ({
          answer: { hasFailed, isLoading, isOutdated, isRequesting },
          title,
        }) => ({
          hasFailed,
          isAwaitingAnswer: isLoading || isRequesting,
          isOutdated,
          title,
        }),
      ),
      sectionTitle: aboutHeading,
    }),
  );
};

const useRecordSourceFacts = () => {
  const { patientReference } = useRecordOwner();
  const { recordSourceRequest } = useRecordSourceNames({
    ...useRecordSourceContext(),
    patientReference,
  });
  const lastReceivedRequest = useLastReceivedRequest(patientReference);
  const { lastReceivedAnswer, sourceCountAnswer } = useRecordSourceAnswers();
  const aboutStatus = useAboutStatus();

  const clinicalSources: Fact = {
    hasFailed: sourceCountAnswer.hasFailed,
    isLoading: sourceCountAnswer.isLoading,
    isOutdated: sourceCountAnswer.isOutdated,
    value: describeCount(
      sourceCountAnswer.sourceCount,
      CLINICAL_SOURCE_COUNT_WORDS,
    ),
  };
  const recordFreshness: Fact = {
    hasFailed: lastReceivedAnswer.hasFailed,
    isLoading: lastReceivedAnswer.isLoading,
    isOutdated: lastReceivedAnswer.isOutdated,
    value: describeRecordFreshness(lastReceivedAnswer.lastReceived),
  };

  return {
    aboutStatus,
    clinicalSources,
    recordFreshness,
    recordSourceRequests: [recordSourceRequest, lastReceivedRequest],
  };
};

export default useRecordSourceFacts;
