import { HomerSimpson, MockClient } from "@medplum/mock";
import { reactContext } from "@medplum/react-hooks";
import { act, render, screen } from "@testing-library/react";
import type { FC } from "react";
import { expect, it, vi } from "vitest";

import { useFamilyMemberHistoryAccessContext } from "../contexts";
import { policyWithoutFamilyHistory, portalPolicy } from "../test-medplum";
import { FamilyMemberHistoryAccessProvider } from "./family-member-history.provider";

const Access: FC = () => (
  <p data-testid="family-history-access">
    {String(useFamilyMemberHistoryAccessContext().isFamilyHistoryAllowed)}
  </p>
);

it("tells whether family history is allowed again each time Medplum refreshes the profile, though nothing else draws the page again", () => {
  const medplum = new MockClient({ profile: HomerSimpson });
  const getAccessPolicy = vi
    .spyOn(medplum, "getAccessPolicy")
    .mockReturnValue(policyWithoutFamilyHistory);
  const refreshProfileUnder = (accessPolicy: typeof portalPolicy) => {
    getAccessPolicy.mockReturnValue(accessPolicy);
    act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));
  };
  render(
    <reactContext.Provider
      value={{ loading: false, medplum, navigate: () => {} }}
    >
      <FamilyMemberHistoryAccessProvider>
        <Access />
      </FamilyMemberHistoryAccessProvider>
    </reactContext.Provider>,
  );
  const access = screen.getByTestId("family-history-access");
  expect(access.textContent).toBe("false");

  refreshProfileUnder(portalPolicy);
  expect(access.textContent).toBe("true");

  refreshProfileUnder(policyWithoutFamilyHistory);
  expect(access.textContent).toBe("false");
});
