import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { RESOURCE_TYPE } from "../../constants/fhir";
import routes, { ROUTE_SEARCH_PARAMETER } from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import { answerPatientPage, interceptSearches } from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import { readAddress } from "../../test-sign-in";

type User = ReturnType<typeof userEvent.setup>;

const theo: WithId<Patient> = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "synthetic-theo",
  name: [{ given: ["Theo"], family: "Synthetic" }],
};

const renderPeopleAndAccess = () => {
  const medplum = new MockClient({ profile: HomerSimpson });
  let hasAccessEnded = false;
  let answerPatientLists = () => {};
  const patientListsHeld = new Promise<void>((resolve) => {
    answerPatientLists = resolve;
  });
  const search = interceptSearches(
    medplum,
    async (searchNow, resourceType, query) => {
      if (resourceType !== RESOURCE_TYPE.PATIENT) {
        return searchNow();
      }
      if (!hasAccessEnded) {
        return answerPatientPage(medplum, query, [theo], 1);
      }
      await patientListsHeld;
      return answerPatientPage(medplum, query, [], 0);
    },
  );
  const router = createMemoryRouter(routeObjects, {
    initialEntries: [routes.PEOPLE_AND_ACCESS],
  });
  render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  return {
    endAccess: () => {
      hasAccessEnded = true;
    },
    router,
    search,
    showThatAccessEnded: () => act(async () => answerPatientLists()),
  };
};

const openTheosRecord = async (
  user: User,
  { endAccess }: ReturnType<typeof renderPeopleAndAccess>,
) => {
  const openRecord = await screen.findByTestId("family-member-open-record");
  endAccess();
  await user.click(openRecord);
  await waitFor(() =>
    expect(screen.getByTestId("home-record-owner")).toHaveTextContent(
      "Theo Synthetic",
    ),
  );
  await waitFor(() =>
    expect(screen.getByTestId("home-greeting")).toHaveFocus(),
  );
};

const expectOwnRecord = (recordOwnerTestIdentifier: string) =>
  waitFor(() =>
    expect(screen.getByTestId(recordOwnerTestIdentifier)).toHaveTextContent(
      "Homer Simpson",
    ),
  );

describe("Focus when the portal closes a family member's record", () => {
  it("stays on Home's heading when the access ends as the record opens", async () => {
    const user = userEvent.setup();
    const portal = renderPeopleAndAccess();
    await openTheosRecord(user, portal);

    await portal.showThatAccessEnded();

    await expectOwnRecord("home-record-owner");
    await waitFor(() =>
      expect(screen.getByTestId("home-greeting")).toHaveFocus(),
    );
  });

  it("goes to the page's heading, without the choice made on that record, which the portal does not ask Medplum for", async () => {
    const user = userEvent.setup();
    const portal = renderPeopleAndAccess();
    await openTheosRecord(user, portal);
    await act(() =>
      portal.router.navigate(
        `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.SEARCH}=eczema`,
      ),
    );
    await screen.findByTestId("health-records-title");
    expect(document.body).toHaveFocus();
    portal.search.mockClear();

    await portal.showThatAccessEnded();

    await expectOwnRecord("health-records-record-owner");
    await waitFor(() =>
      expect(screen.getByTestId("health-records-title")).toHaveFocus(),
    );
    expect(readAddress(portal.router)).toBe(routes.HEALTH_RECORDS);
    expect(
      portal.search.mock.calls.filter(([, query]) =>
        String(query).includes("eczema"),
      ),
    ).toEqual([]);
  });

  it("goes to the heading of the page that is not found", async () => {
    const user = userEvent.setup();
    const portal = renderPeopleAndAccess();
    await openTheosRecord(user, portal);
    await act(() => portal.router.navigate("/no-such-page"));
    await screen.findByTestId("not-found-title");

    await portal.showThatAccessEnded();

    await waitFor(() =>
      expect(screen.getByTestId("not-found-title")).toHaveFocus(),
    );
  });

  it("stays where the patient has moved it outside the page", async () => {
    const user = userEvent.setup();
    const portal = renderPeopleAndAccess();
    await openTheosRecord(user, portal);
    const menuButton = screen.getByTestId("open-navigation");
    menuButton.focus();

    await portal.showThatAccessEnded();

    await expectOwnRecord("home-record-owner");
    expect(menuButton).toHaveFocus();
  });
});

describe("Focus when the patient chooses another record in the header", () => {
  it("does not go to the page's heading, even where the browser ignores the header's request to have it back", async () => {
    const user = userEvent.setup();
    const { router } = renderPeopleAndAccess();
    await screen.findByTestId("family-member-open-record");
    await act(() => router.navigate(routes.MEDICATIONS));

    await user.click(screen.getByTestId("patient-switcher"));
    await user.click(await screen.findByTestId(`patient-option-${theo.id}`));
    await waitFor(() =>
      expect(screen.getByTestId("medications-record-owner")).toHaveTextContent(
        "Theo Synthetic",
      ),
    );
    await user.click(screen.getByTestId("patient-switcher"));
    const ownRecordOption = await screen.findByTestId(
      `patient-option-${HomerSimpson.id}`,
    );
    vi.spyOn(
      screen.getByTestId("patient-switcher"),
      "focus",
    ).mockImplementation(() => undefined);
    act(() => (document.activeElement as HTMLElement).blur());
    fireEvent.click(ownRecordOption);

    await expectOwnRecord("medications-record-owner");
    expect(document.body).toHaveFocus();
  });
});
