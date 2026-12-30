import { HomerSimpson, MockClient } from "@medplum/mock";
import { reactContext } from "@medplum/react-hooks";
import { act, render, screen } from "@testing-library/react";
import type { FC } from "react";
import { expect, it, vi } from "vitest";

import { RESOURCE_TYPE } from "../constants/fhir";
import { useHealthRecordAccessContext } from "../contexts";
import { buildPolicyWithout, portalPolicy } from "../test-medplum";
import { HealthRecordAccessProvider } from "./health-record-access.provider";

const Access: FC = () => {
  const { areDevicesAllowed, isFamilyHistoryAllowed } =
    useHealthRecordAccessContext();
  return (
    <>
      <p data-testid="devices-access">{String(areDevicesAllowed)}</p>
      <p data-testid="family-history-access">
        {String(isFamilyHistoryAllowed)}
      </p>
    </>
  );
};

it.each([
  [RESOURCE_TYPE.DEVICE, "devices-access", "family-history-access"],
  [
    RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
    "family-history-access",
    "devices-access",
  ],
])(
  "tells whether %s is allowed again each time Medplum refreshes the profile, though nothing else draws the page again",
  (resourceType, testIdentifier, otherTestIdentifier) => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const policyWithoutType = buildPolicyWithout(resourceType);
    const getAccessPolicy = vi
      .spyOn(medplum, "getAccessPolicy")
      .mockReturnValue(policyWithoutType);
    const refreshProfileUnder = (accessPolicy: typeof portalPolicy) => {
      getAccessPolicy.mockReturnValue(accessPolicy);
      act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));
    };
    render(
      <reactContext.Provider
        value={{ loading: false, medplum, navigate: () => {} }}
      >
        <HealthRecordAccessProvider>
          <Access />
        </HealthRecordAccessProvider>
      </reactContext.Provider>,
    );
    const access = screen.getByTestId(testIdentifier);
    const otherAccess = screen.getByTestId(otherTestIdentifier);
    expect(access.textContent).toBe("false");
    expect(otherAccess.textContent).toBe("true");

    refreshProfileUnder(portalPolicy);
    expect(access.textContent).toBe("true");

    refreshProfileUnder(policyWithoutType);
    expect(access.textContent).toBe("false");
    expect(otherAccess.textContent).toBe("true");
  },
);
