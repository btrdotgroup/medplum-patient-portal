import type { WithId } from "@medplum/core";
import type { Reference, ServiceRequest } from "@medplum/fhirtypes";

import constant from "../../constants";
import {
  REFERENCE_HISTORY_SEGMENT,
  REFERENCE_SEGMENT_SEPARATOR,
  SERVICE_REQUEST_STATUS,
} from "../../constants/fhir";
import type { HealthRecordNote, RecordSourceNames } from "../../types";
import {
  describeTiming,
  formatPeriodOnPatientCalendar,
  formatRecordDate,
  formatRecordDateTime,
  nameCodeableConcept,
  nameRecordReference,
  nameReference,
  summarizeNote,
} from "../../utilities";

export interface ServiceRequestSummary {
  identifier: string;
  instruction: string;
  isDoNotPerform: boolean;
  notes: HealthRecordNote[];
  occurrence: string;
  performers: string;
  reasons: string;
  received: string;
  requested: string;
  requester: string;
  source: string;
  status: string;
  title: string;
}

const SERVICE_REQUEST_STATUS_WORDS = {
  [SERVICE_REQUEST_STATUS.ACTIVE]: "Open",
  [SERVICE_REQUEST_STATUS.COMPLETED]: "Completed",
  [SERVICE_REQUEST_STATUS.DRAFT]: "Draft",
  [SERVICE_REQUEST_STATUS.ENTERED_IN_ERROR]: "Entered in error",
  [SERVICE_REQUEST_STATUS.ON_HOLD]: "On hold",
  [SERVICE_REQUEST_STATUS.REVOKED]: "Canceled",
  [SERVICE_REQUEST_STATUS.UNKNOWN]: "Status unknown",
} satisfies Record<ServiceRequest["status"], string>;

const LIST_SEPARATOR = ", ";

const REFERENCE_VERSION_SEPARATOR = `${REFERENCE_SEGMENT_SEPARATOR}${REFERENCE_HISTORY_SEGMENT}${REFERENCE_SEGMENT_SEPARATOR}`;

const alternativeList = new Intl.ListFormat(constant.LOCALE, {
  type: "disjunction",
});

const prohibitedPerformerList = new Intl.ListFormat(constant.LOCALE);

const nameServiceRequest = ({
  category = [],
  code,
  doNotPerform,
}: ServiceRequest): string => {
  const name =
    nameCodeableConcept(code) ||
    category.map(nameCodeableConcept).find(Boolean) ||
    "Referral or order";
  return doNotPerform ? `Do not: ${name}` : name;
};

const describeOccurrence = ({
  occurrenceDateTime,
  occurrencePeriod,
  occurrenceTiming,
}: ServiceRequest): string => {
  if (occurrencePeriod) {
    return formatPeriodOnPatientCalendar(occurrencePeriod);
  }
  if (occurrenceTiming) {
    return (
      describeTiming(occurrenceTiming) ||
      nameCodeableConcept(occurrenceTiming.code)
    );
  }
  return formatRecordDateTime(occurrenceDateTime);
};

const listReasons = (serviceRequest: ServiceRequest): string =>
  [
    ...(serviceRequest.reasonCode ?? []).map(nameCodeableConcept),
    ...(serviceRequest.reasonReference ?? []).map((reference) =>
      nameRecordReference(serviceRequest, reference),
    ),
  ]
    .filter(Boolean)
    .join(LIST_SEPARATOR);

const removeVersion = ({ reference }: Reference): string | undefined =>
  reference?.split(REFERENCE_VERSION_SEPARATOR)[0];

const namePerformers = (serviceRequest: ServiceRequest): Set<string> => {
  const namesByIdentifier = new Map<string, string>();
  for (const performer of serviceRequest.performer ?? []) {
    const name = nameReference(serviceRequest, performer).trim();
    const identifier = removeVersion(performer) ?? name;
    if (name && !namesByIdentifier.has(identifier)) {
      namesByIdentifier.set(identifier, name);
    }
  }
  return new Set(namesByIdentifier.values());
};

const listPerformers = (serviceRequest: ServiceRequest): string =>
  (serviceRequest.doNotPerform
    ? prohibitedPerformerList
    : alternativeList
  ).format(namePerformers(serviceRequest));

export const summarizeServiceRequest = (
  serviceRequest: WithId<ServiceRequest>,
  recordSourceNames: RecordSourceNames,
): ServiceRequestSummary => ({
  identifier: serviceRequest.id,
  instruction: serviceRequest.patientInstruction ?? "",
  isDoNotPerform: serviceRequest.doNotPerform ?? false,
  notes: serviceRequest.note?.map(summarizeNote) ?? [],
  occurrence: describeOccurrence(serviceRequest),
  performers: listPerformers(serviceRequest),
  reasons: listReasons(serviceRequest),
  received: formatRecordDate(serviceRequest.meta?.lastUpdated),
  requested: formatRecordDate(serviceRequest.authoredOn),
  requester: nameReference(serviceRequest, serviceRequest.requester),
  source: recordSourceNames.findName(serviceRequest.meta?.source),
  status: SERVICE_REQUEST_STATUS_WORDS[serviceRequest.status],
  title: nameServiceRequest(serviceRequest),
});
