import { AccessPolicyInteraction } from "@medplum/core";
import type { AccessPolicy } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { describe, expect, it, vi } from "vitest";

import demoPatientAccessPolicy from "../../../../../data/core/demo-patient-access-policy.json";
import familyAccessPolicy from "../../../../../data/core/family-access-policy.json";
import limitedFamilyAccessPolicy from "../../../../../data/core/limited-family-access-policy.json";
import patientAccessPolicy from "../../../../../data/core/patient-access-policy.json";
import { RESOURCE_TYPE } from "../../constants/fhir";
import FamilyCareService from "./family-care.service";

const EVERY_RESOURCE_TYPE = "*";

const portalPolicy = patientAccessPolicy as AccessPolicy;
const demoPatientPolicy = demoPatientAccessPolicy as AccessPolicy;

const combinePolicies = (...accessPolicies: AccessPolicy[]): AccessPolicy => ({
  resourceType: RESOURCE_TYPE.ACCESS_POLICY,
  resource: accessPolicies.flatMap(({ resource }) => resource ?? []),
});

const buildPolicy = (resource: AccessPolicy["resource"]): AccessPolicy => ({
  resourceType: RESOURCE_TYPE.ACCESS_POLICY,
  resource,
});

const isRequestAllowedUnder = (accessPolicy: AccessPolicy | undefined) => {
  const medplum = new MockClient({ profile: HomerSimpson });
  vi.spyOn(medplum, "getAccessPolicy").mockReturnValue(accessPolicy);
  return new FamilyCareService(medplum).isRequestAllowed();
};

describe("FamilyCareService", () => {
  it.each<[string, AccessPolicy]>([
    ["the portal's own policy", portalPolicy],
    [
      "the portal's policy beside a dependent's full family access",
      combinePolicies(portalPolicy, familyAccessPolicy as AccessPolicy),
    ],
    [
      "the portal's policy beside limited family access",
      combinePolicies(portalPolicy, limitedFamilyAccessPolicy as AccessPolicy),
    ],
  ])("allows a family care request under %s", (_case, accessPolicy) => {
    expect(isRequestAllowedUnder(accessPolicy)).toBe(true);
  });

  it.each<[string, AccessPolicy]>([
    ["the demo patients' policy", demoPatientPolicy],
    [
      "the demo patients' policy beside a dependent's full family access",
      combinePolicies(demoPatientPolicy, familyAccessPolicy as AccessPolicy),
    ],
    [
      "the demo patients' policy beside limited family access",
      combinePolicies(
        demoPatientPolicy,
        limitedFamilyAccessPolicy as AccessPolicy,
      ),
    ],
  ])("allows no family care request under %s", (_case, accessPolicy) => {
    expect(isRequestAllowedUnder(accessPolicy)).toBe(false);
  });

  it("allows a family care request to an account with no access policy, which Medplum lets do anything in its project", () => {
    expect(isRequestAllowedUnder(undefined)).toBe(true);
  });

  it.each<[string, AccessPolicy, boolean]>([
    [
      "a consent entry that lists no interaction, meaning every one,",
      buildPolicy([{ resourceType: RESOURCE_TYPE.CONSENT }]),
      true,
    ],
    [
      "an entry for every resource type",
      buildPolicy([{ resourceType: EVERY_RESOURCE_TYPE }]),
      true,
    ],
    [
      "a consent entry marked read only",
      buildPolicy([{ resourceType: RESOURCE_TYPE.CONSENT, readonly: true }]),
      false,
    ],
    [
      "a create entry for another resource type only",
      buildPolicy([
        {
          resourceType: RESOURCE_TYPE.PATIENT,
          interaction: [AccessPolicyInteraction.CREATE],
        },
      ]),
      false,
    ],
    ["a policy with no entries", buildPolicy(undefined), false],
  ])("reads %s as Medplum does", (_case, accessPolicy, isRequestAllowed) => {
    expect(isRequestAllowedUnder(accessPolicy)).toBe(isRequestAllowed);
  });

  it("reads whether a request is allowed again each time Medplum refreshes the profile, until the subscription ends", () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const getAccessPolicy = vi
      .spyOn(medplum, "getAccessPolicy")
      .mockReturnValue(portalPolicy);
    const onRequestAccessChange = vi.fn();
    const endSubscription = new FamilyCareService(
      medplum,
    ).subscribeToRequestAccess(onRequestAccessChange);

    getAccessPolicy.mockReturnValue(demoPatientPolicy);
    medplum.dispatchEvent({ type: "profileRefreshed" });
    getAccessPolicy.mockReturnValue(portalPolicy);
    medplum.dispatchEvent({ type: "profileRefreshed" });
    endSubscription();
    getAccessPolicy.mockReturnValue(demoPatientPolicy);
    medplum.dispatchEvent({ type: "profileRefreshed" });

    expect(onRequestAccessChange.mock.calls).toEqual([[false], [true]]);
  });
});
