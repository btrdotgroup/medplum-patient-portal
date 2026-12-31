import { useEffect, useRef, useState } from "react";

import { useFamilyCareContext, usePatientContext } from "../../contexts";
import { useReader, useRetryNotice } from "../../hooks";
import {
  summarizeFamilyMembers,
  summarizeRequests,
} from "./family-member-summary";

const useFamilyMembers = () => {
  const { accountPatient, listPatients, patientListState } =
    usePatientContext();
  const { consentListState, isRequestAllowed, listConsents } =
    useFamilyCareContext();
  const patientList = useReader(patientListState);
  const consentList = useReader(consentListState);
  const [arrivedAt] = useState(() => new Date());

  useEffect(() => {
    void Promise.allSettled([listConsents()]);
  }, [listConsents]);

  const familyMembersHeadingReference = useRef<HTMLHeadingElement>(null);
  const { hasFailedAgain, isRetrying, message, retry } = useRetryNotice({
    focusTargetReference: familyMembersHeadingReference,
    requests: [
      { error: patientList.error, retry: listPatients },
      { error: consentList.error, retry: listConsents },
    ],
  });

  const hasAnswers = patientList.hasAnswer && consentList.hasAnswer;
  const patients = patientList.result ?? [];
  const consents = consentList.result ?? [];
  const summaryPatient = hasAnswers ? accountPatient : undefined;

  return {
    familyMembers: summaryPatient
      ? summarizeFamilyMembers(summaryPatient, patients, consents, arrivedAt)
      : [],
    familyMembersHeadingReference,
    hasAccessFailed: message !== null,
    hasAnswers,
    hasFailedAgain,
    isRequestAllowed,
    isRetrying,
    requests: summaryPatient
      ? summarizeRequests(summaryPatient, patients, consents, arrivedAt)
      : [],
    retryAccess: retry,
  };
};

export default useFamilyMembers;
