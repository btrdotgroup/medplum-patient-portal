import { Operator, type Filter } from "@medplum/core";

import {
  FAMILY_MEMBER_HISTORY_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import type {
  FamilyMemberHistoryPage,
  ListFamilyMemberHistoriesParameters,
  ServiceResponse,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const TEXT_SEARCH_PARAMETERS = [
  SEARCH_PARAMETER.RELATIONSHIP,
  SEARCH_PARAMETER.CODE,
];

export default class FamilyMemberHistoryService extends MedplumService {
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
      ...MedplumService.toAnyParameterFilters(
        recordFilter,
        TEXT_SEARCH_PARAMETERS,
      ),
    ];
  }
}
