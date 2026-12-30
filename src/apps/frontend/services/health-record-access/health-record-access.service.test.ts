import type { AccessPolicy } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { describe, expect, it, vi } from "vitest";

import demoPatientAccessPolicy from "../../../../../data/core/demo-patient-access-policy.json";
import familyAccessPolicy from "../../../../../data/core/family-access-policy.json";
import limitedFamilyAccessPolicy from "../../../../../data/core/limited-family-access-policy.json";
import { RESOURCE_TYPE } from "../../constants/fhir";
import { buildPolicyWithout, portalPolicy } from "../../test-medplum";
import HealthRecordAccessService from "./health-record-access.service";

const readAccessUnder = (accessPolicy: AccessPolicy | undefined) => {
  const medplum = new MockClient({ profile: HomerSimpson });
  vi.spyOn(medplum, "getAccessPolicy").mockReturnValue(accessPolicy);
  const healthRecordAccessService = new HealthRecordAccessService(medplum);
  return {
    devices: healthRecordAccessService.areDevicesAllowed(),
    familyHistory: healthRecordAccessService.isFamilyHistoryAllowed(),
  };
};

describe("HealthRecordAccessService", () => {
  it.each<
    [
      string,
      AccessPolicy | undefined,
      { devices: boolean; familyHistory: boolean },
    ]
  >([
    [
      "the portal's policy",
      portalPolicy,
      { devices: true, familyHistory: true },
    ],
    [
      "the demo patients' policy",
      demoPatientAccessPolicy as AccessPolicy,
      { devices: true, familyHistory: true },
    ],
    [
      "the family policy",
      familyAccessPolicy as AccessPolicy,
      { devices: true, familyHistory: true },
    ],
    [
      "the limited family policy",
      limitedFamilyAccessPolicy as AccessPolicy,
      { devices: false, familyHistory: false },
    ],
    [
      "a portal's policy that does not name devices yet",
      buildPolicyWithout(RESOURCE_TYPE.DEVICE),
      { devices: false, familyHistory: true },
    ],
    [
      "a portal's policy that does not name family history yet",
      buildPolicyWithout(RESOURCE_TYPE.FAMILY_MEMBER_HISTORY),
      { devices: true, familyHistory: false },
    ],
    [
      "no access policy, which Medplum lets do anything",
      undefined,
      { devices: true, familyHistory: true },
    ],
  ])(
    "reads whether devices and family history may be searched under %s",
    (_case, accessPolicy, access) => {
      expect(readAccessUnder(accessPolicy)).toEqual(access);
    },
  );

  it("tells of each access policy Medplum reads, until the subscription ends", () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const onAccessPolicyRead = vi.fn();
    const endSubscription = new HealthRecordAccessService(
      medplum,
    ).subscribeToHealthRecordAccess(onAccessPolicyRead);

    medplum.dispatchEvent({ type: "profileRefreshed" });
    medplum.dispatchEvent({ type: "profileRefreshed" });
    endSubscription();
    medplum.dispatchEvent({ type: "profileRefreshed" });

    expect(onAccessPolicyRead).toHaveBeenCalledTimes(2);
  });
});
