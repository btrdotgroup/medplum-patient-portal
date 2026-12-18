import { afterEach, describe, expect, it } from "vitest";

import constant from "../../constants";
import MedplumService from "./medplum.service";

const ACTIVE_LOGIN = constant.MEDPLUM_ACTIVE_LOGIN_STORAGE_KEY;
const PREFIXED_ACTIVE_LOGIN = `${constant.MEDPLUM_STORAGE_PREFIX}${ACTIVE_LOGIN}`;
const STORED_LOGIN = JSON.stringify({ accessToken: "synthetic-token" });

describe("MedplumService.createMedplumClient", () => {
  afterEach(() => localStorage.clear());

  it("moves a session stored without the prefix under it, so a patient signed in before stays signed in", () => {
    localStorage.setItem(ACTIVE_LOGIN, STORED_LOGIN);

    const medplum = MedplumService.createMedplumClient();

    expect(localStorage.getItem(ACTIVE_LOGIN)).toBeNull();
    expect(localStorage.getItem(PREFIXED_ACTIVE_LOGIN)).toBe(STORED_LOGIN);
    expect(medplum.getActiveLogin()).toEqual(JSON.parse(STORED_LOGIN));
  });

  it("keeps a session already stored under the prefix, and removes the older one", () => {
    const olderLogin = JSON.stringify({ accessToken: "synthetic-older-token" });
    localStorage.setItem(PREFIXED_ACTIVE_LOGIN, STORED_LOGIN);
    localStorage.setItem(ACTIVE_LOGIN, olderLogin);

    MedplumService.createMedplumClient();

    expect(localStorage.getItem(PREFIXED_ACTIVE_LOGIN)).toBe(STORED_LOGIN);
    expect(localStorage.getItem(ACTIVE_LOGIN)).toBeNull();
  });

  it("leaves the portal's own notes when Medplum's client ends the session", () => {
    localStorage.setItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY, "true");
    localStorage.setItem(PREFIXED_ACTIVE_LOGIN, STORED_LOGIN);

    MedplumService.createMedplumClient().clear();

    expect(localStorage.getItem(PREFIXED_ACTIVE_LOGIN)).toBeNull();
    expect(localStorage.getItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY)).toBe(
      "true",
    );
  });
});
