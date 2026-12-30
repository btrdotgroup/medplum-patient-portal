import {
  createReference,
  getReferenceString,
  Operator,
  type WithId,
} from "@medplum/core";
import type { FamilyMemberHistory, Patient } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { describe, expect, it } from "vitest";

import {
  FAMILY_MEMBER_HISTORY_STATUS,
  RESOURCE_TYPE,
  SEARCH_FILTER_PARAMETER,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import { readSearchRequest } from "../../test-medplum";
import { answerAsServer } from "../../test-record-filter";
import FamilyMemberHistoryService from "./family-member-history.service";

const eleanor: WithId<Patient> = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "eleanor",
};

const listConditionsFoundBy = async (text: string, conditions: string[]) => {
  const medplum = new MockClient({ profile: HomerSimpson });
  for (const condition of conditions) {
    await medplum.createResource<FamilyMemberHistory>({
      resourceType: RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
      status: FAMILY_MEMBER_HISTORY_STATUS.COMPLETED,
      patient: createReference(eleanor),
      relationship: { text: "Mother" },
      condition: [{ code: { text: condition } }],
    });
  }
  const search = answerAsServer(medplum);
  const { data } = await new FamilyMemberHistoryService(
    medplum,
  ).listFamilyMemberHistories({
    patientReference: getReferenceString(eleanor),
    previousPage: null,
    recordFilter: { sourceAddresses: [], text },
  });
  return {
    found: data?.resources.map(({ condition }) => condition?.[0].code.text),
    filters: search.mock.calls.map(
      ([resourceType, query]) =>
        readSearchRequest(medplum, resourceType, query).filters,
    ),
  };
};

describe("FamilyMemberHistoryService", () => {
  it("asks in one filter for the text in the relationship or in a condition's name", async () => {
    const { filters } = await listConditionsFoundBy("diabetes", []);

    for (const searchFilters of filters) {
      expect(searchFilters).toEqual(
        expect.arrayContaining([
          {
            code: SEARCH_FILTER_PARAMETER,
            operator: Operator.EQUALS,
            value: `${SEARCH_PARAMETER.RELATIONSHIP} co "diabetes" or ${SEARCH_PARAMETER.CODE} co "diabetes"`,
          },
        ]),
      );
    }
    expect(filters).not.toHaveLength(0);
  });

  it("sends a control character as it is, never as the letter Medplum would read in its escape", async () => {
    const { filters } = await listConditionsFoundBy("\b", []);

    expect(
      filters
        .flat()
        .filter((filter) => filter?.code === SEARCH_FILTER_PARAMETER)
        .map((filter) => filter?.value),
    ).toEqual(
      filters.map(
        () =>
          `${SEARCH_PARAMETER.RELATIONSHIP} co "\b" or ${SEARCH_PARAMETER.CODE} co "\b"`,
      ),
    );
  });

  it("sends no text filter when nothing is searched for", async () => {
    const { filters } = await listConditionsFoundBy("", []);

    expect(filters.flat()).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: SEARCH_FILTER_PARAMETER }),
      ]),
    );
  });

  it.each([
    ["a comma", "diabetes, type", "Diabetes, type 2"],
    ["quotation marks", '"sugar"', 'So-called "sugar" disease'],
    ["a backslash", "back\\slash", "Back\\slash"],
    ["words of the filter itself", 'x" or code co "', 'Named x" or code co "y'],
  ])(
    "finds a name with %s in it as it is written, and no other",
    async (_case, text, condition) => {
      const { found } = await listConditionsFoundBy(text, [
        condition,
        "Diabetes",
        "Type 2 sugar disease",
      ]);

      expect(found).toEqual([condition]);
    },
  );
});
