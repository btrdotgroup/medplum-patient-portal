import { ClientStorage, encodeBase64Url, type WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { act, screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import type { createMemoryRouter } from "react-router";
import { vi } from "vitest";

import constant from "./constants";
import routes, {
  CARE_PLANS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "./constants/routes";
import { FIRST_PAGE_WAIT } from "./test-timeouts";

type Router = ReturnType<typeof createMemoryRouter>;

type User = ReturnType<typeof userEvent.setup>;

export const GOALS_PATH = `${routes.CARE_PLANS}?${ROUTE_SEARCH_PARAMETER.TAB}=${CARE_PLANS_TAB.GOALS.key}`;

export const createPortalClient = (
  options?: ConstructorParameters<typeof MockClient>[0],
) =>
  new MockClient({
    ...options,
    storage: new ClientStorage(localStorage, constant.MEDPLUM_STORAGE_PREFIX),
  });

export const clearMedplumStorage = () => createPortalClient().clear();

export const endSession = (medplum: MockClient) =>
  act(() => {
    medplum.clear();
    medplum.mock.setProfile(undefined);
  });

export const readAddress = ({ state: { location } }: Router) =>
  `${location.pathname}${location.search}${location.hash}`;

export const createMedplumAccessToken = (
  secondsUntilExpiry: number,
  loginIdentifier = "synthetic-login",
  issuedAt = Date.now(),
) =>
  [
    { alg: "none" },
    {
      login_id: loginIdentifier,
      exp: Math.floor(issuedAt / 1000) + secondsUntilExpiry,
    },
  ]
    .map((part) => encodeBase64Url(JSON.stringify(part)))
    .concat("synthetic-signature")
    .join(".");

export const answerSignIn = (
  medplum: MockClient,
  patient: Patient = HomerSimpson,
) => {
  vi.spyOn(medplum, "startLogin").mockResolvedValue({
    login: "synthetic-login",
    code: "synthetic-code",
  });
  vi.spyOn(medplum, "processCode").mockImplementation(async () => {
    medplum.mock.setProfile(patient);
    return patient as WithId<Patient>;
  });
};

export const fillSignInForm = async (
  user: User,
  email = "patient@example.com",
) => {
  await user.type(await screen.findByTestId("email"), email);
  await user.type(screen.getByTestId("password"), "password");
  await user.click(screen.getByTestId("sign-in"));
};

export const signIn = async (
  user: User,
  medplum: MockClient,
  patient?: Patient,
) => {
  answerSignIn(medplum, patient);
  await fillSignInForm(user);
  await screen.findByTestId("sign-out", {}, FIRST_PAGE_WAIT);
};
