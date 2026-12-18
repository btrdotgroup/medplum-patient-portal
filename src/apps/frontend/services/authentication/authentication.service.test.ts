import { HomerSimpson, MockClient } from "@medplum/mock";
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import AuthenticationService from "./authentication.service";

describe("AuthenticationService.signOut", () => {
  it("ends the session though the browser has no room for the note that the patient signed out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("No room", "QuotaExceededError");
    });
    const medplum = new MockClient({ profile: HomerSimpson });
    const signOut = vi.spyOn(medplum, "signOut").mockResolvedValue();

    await new AuthenticationService(medplum).signOut();

    expect(signOut).toHaveBeenCalledOnce();
    expect(
      localStorage.getItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY),
    ).toBeNull();
  });

  it("keeps a note that a patient signed out earlier though the browser has no room to write it again", async () => {
    localStorage.setItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY, "true");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("No room", "QuotaExceededError");
    });
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "signOut").mockResolvedValue();

    await new AuthenticationService(medplum).signOut();

    expect(localStorage.getItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY)).toBe(
      "true",
    );
  });
});
