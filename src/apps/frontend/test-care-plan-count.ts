import { getReferenceString } from "@medplum/core";
import type { CarePlan } from "@medplum/fhirtypes";
import type { MockClient } from "@medplum/mock";

import constant from "./constants";
import {
  CARE_PLAN_INTENT,
  CARE_PLAN_STATUS,
  RESOURCE_TYPE,
} from "./constants/fhir";
import { createCarePlan } from "./test-medplum";

interface CarePlanCountCase {
  carePlans: Partial<CarePlan>[];
  countText: string;
  currentCareTexts: string[];
  description: string;
}

const eczemaCare: Partial<CarePlan> = {
  title: "Eczema care",
  period: { start: "2026-10-20" },
};

const skinBiopsy: Partial<CarePlan> = {
  title: "Skin biopsy",
  intent: CARE_PLAN_INTENT.PROPOSAL,
  period: { start: "2026-12-01" },
};

const lightTherapy: Partial<CarePlan> = {
  title: "Light therapy",
  intent: CARE_PLAN_INTENT.OPTION,
  period: { start: "2026-12-02" },
};

const ECZEMA_CARE_TEXT =
  "Eczema careOctober 20, 2026Ongoing in sourceView record";

const ONGOING_PLANS_BEYOND_ONE_PAGE = constant.SEARCH_PAGE_SIZE + 1;

export const CARE_PLAN_COUNT_CASES: CarePlanCountCase[] = [
  {
    description: "one ordered, two only suggested",
    carePlans: [
      { ...eczemaCare, intent: CARE_PLAN_INTENT.ORDER },
      skinBiopsy,
      lightTherapy,
    ],
    countText: "1 ongoing plan",
    currentCareTexts: [ECZEMA_CARE_TEXT],
  },
  {
    description: "one planned",
    carePlans: [{ ...eczemaCare, intent: CARE_PLAN_INTENT.PLAN }],
    countText: "1 ongoing plan",
    currentCareTexts: [ECZEMA_CARE_TEXT],
  },
  {
    description: "one only proposed",
    carePlans: [skinBiopsy],
    countText: "No ongoing plans",
    currentCareTexts: [],
  },
  {
    description: "one only offered as an option",
    carePlans: [lightTherapy],
    countText: "No ongoing plans",
    currentCareTexts: [],
  },
  {
    description: "two ongoing and three that are not",
    carePlans: [
      eczemaCare,
      { title: "Physiotherapy", intent: CARE_PLAN_INTENT.ORDER },
      {
        title: "Diet",
        status: CARE_PLAN_STATUS.ON_HOLD,
        period: { start: "2026-12-05" },
      },
      skinBiopsy,
      {
        title: "Asthma care",
        period: { start: "2026-12-10" },
        subject: {
          reference: getReferenceString({
            resourceType: RESOURCE_TYPE.PATIENT,
            id: "another-patient",
          }),
        },
      },
    ],
    countText: "2 ongoing plans",
    currentCareTexts: [
      ECZEMA_CARE_TEXT,
      "PhysiotherapyOngoing in sourceView record",
      "DietDecember 5, 2026On holdView record",
    ],
  },
  {
    description: "more than one page of agreed plans",
    carePlans: [
      ...Array.from(
        { length: ONGOING_PLANS_BEYOND_ONE_PAGE },
        () => eczemaCare,
      ),
      skinBiopsy,
    ],
    countText: `${ONGOING_PLANS_BEYOND_ONE_PAGE} ongoing plans`,
    currentCareTexts: Array.from(
      { length: constant.SEARCH_PREVIEW_SIZE },
      () => ECZEMA_CARE_TEXT,
    ),
  },
];

export const createCarePlans = (
  medplum: MockClient,
  carePlans: Partial<CarePlan>[],
): Promise<CarePlan[]> =>
  Promise.all(
    carePlans.map((carePlan) =>
      createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, carePlan),
    ),
  );
