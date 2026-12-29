import {
  AccessPolicyInteraction,
  escapeSearchValue,
  Operator,
  type Filter,
} from "@medplum/core";

import {
  FAMILY_MEMBER_HISTORY_STATUS,
  RESOURCE_TYPE,
  SEARCH_FILTER_OPERATOR,
  SEARCH_FILTER_PARAMETER,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import type {
  FamilyMemberHistoryPage,
  ListFamilyMemberHistoriesParameters,
  RecordFilter,
  ServiceResponse,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const QUOTED_CHARACTERS_TO_ESCAPE = /["\\]/g;

const TEXT_SEARCH_PARAMETERS = [
  SEARCH_PARAMETER.RELATIONSHIP,
  SEARCH_PARAMETER.CODE,
];

export default class FamilyMemberHistoryService extends MedplumService {
  isFamilyHistoryAllowed = (): boolean =>
    this.allowsInteractions([
      [RESOURCE_TYPE.FAMILY_MEMBER_HISTORY, AccessPolicyInteraction.SEARCH],
    ]);

  subscribeToFamilyHistoryAccess = (
    onAccessPolicyRead: () => void,
  ): (() => void) => this.subscribeToAccessPolicy(onAccessPolicyRead);

  listFamilyMemberHistories = (
    parameters: ListFamilyMemberHistoriesParameters,
  ): Promise<ServiceResponse<FamilyMemberHistoryPage>> =>
    this.searchPage(
      RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
      {
        dateParameter: SEARCH_PARAMETER.DATE,
        filters: FamilyMemberHistoryService.toFilters(parameters),
      },
      parameters.previousPage,
    );

  private static toFilters({
    patientReference,
    recordFilter,
  }: ListFamilyMemberHistoriesParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: patientReference,
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.NOT,
        value: FAMILY_MEMBER_HISTORY_STATUS.ENTERED_IN_ERROR,
      },
      ...MedplumService.toSourceFilters(recordFilter),
      ...FamilyMemberHistoryService.toTextFilters(recordFilter),
    ];
  }

  private static toTextFilters({ text }: RecordFilter): Filter[] {
    const escapedText = escapeSearchValue(text).replaceAll(
      QUOTED_CHARACTERS_TO_ESCAPE,
      String.raw`\$&`,
    );
    return text
      ? [
          {
            code: SEARCH_FILTER_PARAMETER,
            operator: Operator.EQUALS,
            value: TEXT_SEARCH_PARAMETERS.map(
              (searchParameter) =>
                `${searchParameter} ${SEARCH_FILTER_OPERATOR.CONTAINS} "${escapedText}"`,
            ).join(` ${SEARCH_FILTER_OPERATOR.OR} `),
          },
        ]
      : [];
  }
}
