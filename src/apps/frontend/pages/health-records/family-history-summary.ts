import {
  capitalize,
  getCodeBySystem,
  getReferenceString,
  type WithId,
} from "@medplum/core";
import type {
  Age,
  CodeableConcept,
  FamilyMemberHistory,
  FamilyMemberHistoryCondition,
  Period,
  Quantity,
  Range,
} from "@medplum/fhirtypes";

import {
  CODE_SYSTEM,
  FAMILY_MEMBER_HISTORY_ABSENT_REASON,
  FAMILY_MEMBER_HISTORY_STATUS,
  QUANTITY_COMPARATOR,
  TIMING_PERIOD_UNIT,
} from "../../constants/fhir";
import type { RecordSourceNames, TimeUnit } from "../../types";
import {
  formatRecordDate,
  formatRecordDateTime,
  humanizeCode,
  isTimeUnit,
  joinDetails,
  nameCodeableConcept,
  nameTimeUnit,
  summarizeNote,
} from "../../utilities";
import type {
  HealthRecordRelative,
  HealthRecordSummary,
  RelativeCondition,
} from "./health-record-summary";

export const NO_CONDITIONS_TEXT = "No conditions recorded";

const AGE_ENDING = /[\s-]+(old|of age)$/i;
const ANNOTATION_BRACES = /[{}]/g;

const TIME_UNIT_PATTERNS: [RegExp, TimeUnit][] = [
  [/^(y(\.?o)?|yrs?|years?)\.?$/i, TIMING_PERIOD_UNIT.YEAR],
  [/^(mos?|months?)\.?$/i, TIMING_PERIOD_UNIT.MONTH],
  [/^(wks?|weeks?)\.?$/i, TIMING_PERIOD_UNIT.WEEK],
  [/^(d|days?)\.?$/i, TIMING_PERIOD_UNIT.DAY],
];

const STATUS_WORDS = new Map<string, string>([
  [FAMILY_MEMBER_HISTORY_STATUS.COMPLETED, "Recorded"],
  [FAMILY_MEMBER_HISTORY_STATUS.HEALTH_UNKNOWN, "Health unknown"],
  [FAMILY_MEMBER_HISTORY_STATUS.PARTIAL, "Partly recorded"],
]);

const ABSENT_REASONS = [
  {
    ...FAMILY_MEMBER_HISTORY_ABSENT_REASON.DEFERRED,
    words: "The information can be given later",
  },
  {
    ...FAMILY_MEMBER_HISTORY_ABSENT_REASON.SUBJECT_UNKNOWN,
    words: "The relative is not known",
  },
  {
    ...FAMILY_MEMBER_HISTORY_ABSENT_REASON.UNABLE_TO_OBTAIN,
    words: "The information could not be obtained",
  },
  {
    ...FAMILY_MEMBER_HISTORY_ABSENT_REASON.WITHHELD,
    words: "The information was not shared",
  },
];

const readUnitWords = ({ code, unit }: Quantity): string =>
  (unit ?? code ?? "")
    .replaceAll(ANNOTATION_BRACES, "")
    .trim()
    .replace(AGE_ENDING, "");

const findTimeUnit = (quantity: Quantity): TimeUnit | undefined => {
  const { code } = quantity;
  const unitWords = readUnitWords(quantity);
  if (code && isTimeUnit(code)) {
    return code;
  }
  if (!unitWords) {
    return TIMING_PERIOD_UNIT.YEAR;
  }
  const [, namedUnit] =
    TIME_UNIT_PATTERNS.find(([pattern]) => pattern.test(unitWords)) ?? [];
  return namedUnit ?? (isTimeUnit(unitWords) ? unitWords : undefined);
};

const nameAge = (quantity: Quantity): string => {
  const { value } = quantity;
  if (value === undefined) {
    return "";
  }
  const timeUnit = findTimeUnit(quantity);
  if (timeUnit === TIMING_PERIOD_UNIT.YEAR) {
    return `age ${value}`;
  }
  const unitName = timeUnit
    ? nameTimeUnit(timeUnit, value === 1)
    : readUnitWords(quantity);
  return `${value} ${unitName} old`;
};

const describeWhenAged = (
  quantity: Quantity,
  comparator: Age["comparator"],
): string => {
  const age = nameAge(quantity);
  if (!age) {
    return "";
  }
  switch (comparator) {
    case QUANTITY_COMPARATOR.LESS_THAN:
      return `before ${age}`;
    case QUANTITY_COMPARATOR.LESS_OR_EQUAL:
      return `at ${age} or earlier`;
    case QUANTITY_COMPARATOR.GREATER_OR_EQUAL:
      return `at ${age} or later`;
    case QUANTITY_COMPARATOR.GREATER_THAN:
      return `after ${age}`;
    default:
      return `at ${age}`;
  }
};

const describeAge = (age: Age | undefined): string =>
  age ? describeWhenAged(age, age.comparator) : "";

const fillUnitFrom = (quantity: Quantity, otherEnd: Quantity): Quantity =>
  quantity.code || quantity.unit
    ? quantity
    : { ...quantity, code: otherEnd.code, unit: otherEnd.unit };

const describeAgeRange = (range: Range = {}): string => {
  const { high: recordedHigh = {}, low: recordedLow = {} } = range;
  const high = fillUnitFrom(recordedHigh, recordedLow);
  const low = fillUnitFrom(recordedLow, recordedHigh);
  const lowAge = nameAge(low);
  const highAge = nameAge(high);
  if (lowAge && highAge) {
    return lowAge === highAge
      ? `at ${lowAge}`
      : `between ${lowAge} and ${highAge}`;
  }
  return (
    describeWhenAged(low, QUANTITY_COMPARATOR.GREATER_OR_EQUAL) ||
    describeWhenAged(high, QUANTITY_COMPARATOR.LESS_OR_EQUAL)
  );
};

const describePeriod = ({ end, start }: Period = {}): string => {
  const startDate = formatRecordDate(start);
  const endDate = formatRecordDate(end);
  if (startDate && endDate && startDate !== endDate) {
    return `between ${startDate} and ${endDate}`;
  }
  return startDate || (endDate && `by ${endDate}`);
};

const describeOnset = ({
  onsetAge,
  onsetPeriod,
  onsetRange,
  onsetString,
}: FamilyMemberHistoryCondition): string => {
  const onset =
    describeAge(onsetAge) ||
    describeAgeRange(onsetRange) ||
    describePeriod(onsetPeriod);
  if (onset) {
    return `Started ${onset}`;
  }
  return onsetString ? `Started: ${onsetString}` : "";
};

const summarizeRelativeCondition = (
  condition: FamilyMemberHistoryCondition,
): RelativeCondition => {
  const onset = describeOnset(condition);
  const outcome = nameCodeableConcept(condition.outcome);
  return {
    description: "",
    details: joinDetails(
      onset,
      outcome ? `Outcome: ${outcome}` : "",
      condition.contributedToDeath ? "Contributed to their death" : "",
    ),
    name: nameCodeableConcept(condition.code) || "Condition",
    notes: condition.note?.map(summarizeNote) ?? [],
    onset,
  };
};

const describeDeath = ({
  deceasedAge,
  deceasedBoolean,
  deceasedDate,
  deceasedRange,
  deceasedString,
}: FamilyMemberHistory): string =>
  capitalize(describeAge(deceasedAge) || describeAgeRange(deceasedRange)) ||
  formatRecordDate(deceasedDate) ||
  deceasedString ||
  (deceasedBoolean ? "Yes" : "");

const summarizeRelative = (
  familyMemberHistory: FamilyMemberHistory,
): HealthRecordRelative => ({
  conditions:
    familyMemberHistory.condition?.map(summarizeRelativeCondition) ?? [],
  deceased: describeDeath(familyMemberHistory),
  name: familyMemberHistory.name ?? "",
});

const nameAbsentReason = (dataAbsentReason: CodeableConcept): string => {
  const { text } = dataAbsentReason;
  const reasonCode = getCodeBySystem(
    dataAbsentReason,
    CODE_SYSTEM.HISTORY_ABSENT_REASON,
  );
  const reason = ABSENT_REASONS.find(({ code }) => code === reasonCode);
  if (text && text.toLowerCase() !== reason?.display.toLowerCase()) {
    return text;
  }
  return reason?.words ?? nameCodeableConcept(dataAbsentReason);
};

const listAbsentReasons = ({
  dataAbsentReason,
}: FamilyMemberHistory): string[] => {
  const reason = dataAbsentReason ? nameAbsentReason(dataAbsentReason) : "";
  return reason ? [reason] : [];
};

const summarizeFamilyMemberHistory = (
  familyMemberHistory: WithId<FamilyMemberHistory>,
  recordSourceNames: RecordSourceNames,
): HealthRecordSummary => ({
  author: "",
  date: formatRecordDate(familyMemberHistory.date),
  dateTime: familyMemberHistory.date,
  device: null,
  identifier: getReferenceString(familyMemberHistory),
  notes: familyMemberHistory.note?.map(summarizeNote) ?? [],
  reactions: [],
  received: formatRecordDateTime(familyMemberHistory.meta?.lastUpdated),
  relative: summarizeRelative(familyMemberHistory),
  source: recordSourceNames.findName(familyMemberHistory.meta?.source),
  status:
    STATUS_WORDS.get(familyMemberHistory.status) ??
    humanizeCode(familyMemberHistory.status),
  statusReasons: listAbsentReasons(familyMemberHistory),
  title:
    capitalize(nameCodeableConcept(familyMemberHistory.relationship)) ||
    "Relative",
  value: "",
  verification: "",
});

export default summarizeFamilyMemberHistory;
