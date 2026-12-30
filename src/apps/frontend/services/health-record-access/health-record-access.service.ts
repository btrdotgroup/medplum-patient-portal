import { AccessPolicyInteraction } from "@medplum/core";

import { RESOURCE_TYPE } from "../../constants/fhir";
import MedplumService from "../medplum/medplum.service";

export default class HealthRecordAccessService extends MedplumService {
  areDevicesAllowed = (): boolean =>
    this.allowsInteractions([
      [RESOURCE_TYPE.DEVICE, AccessPolicyInteraction.SEARCH],
    ]);

  isFamilyHistoryAllowed = (): boolean =>
    this.allowsInteractions([
      [RESOURCE_TYPE.FAMILY_MEMBER_HISTORY, AccessPolicyInteraction.SEARCH],
    ]);

  subscribeToHealthRecordAccess = (
    onAccessPolicyRead: () => void,
  ): (() => void) => this.subscribeToAccessPolicy(onAccessPolicyRead);
}
