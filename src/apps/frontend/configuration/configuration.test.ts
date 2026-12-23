import { describe, expect, it } from "vitest";

import { readConfiguration } from "./configuration";

const DEMO_PATIENTS = [
  {
    name: "Eleanor Walsh",
    journey: "Three clinics · one active plan",
    record: "Eczema care, a care review to come, records of every kind.",
    sources: ["Oak Dermatology", "Harbor Laboratory"],
    email: "eleanor.walsh@example.com",
    password: "synthetic-password",
  },
  {
    name: "Liam Carter",
    journey: "Seen once",
    record: "One urgent care visit, for strep throat.",
    sources: ["Cedar Urgent Care"],
    email: "liam.carter@example.com",
    password: "synthetic-password",
  },
];

const readDemoPatients = (setting: string | undefined) =>
  readConfiguration({
    VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
    VITE_MEDPLUM_PROJECT_IDENTIFIER: "synthetic-project",
    VITE_DEMO_PATIENTS: setting,
  }).demoPatients;

describe("readConfiguration", () => {
  it("reads the Medplum server address and project identifier", () => {
    expect(
      readConfiguration({
        VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
        VITE_MEDPLUM_PROJECT_IDENTIFIER: "synthetic-project",
      }),
    ).toEqual({
      medplumServerAddress: "http://localhost:8103/",
      medplumProjectIdentifier: "synthetic-project",
      isPasswordResetEnabled: false,
      isSignUpEnabled: false,
      demoPatients: [],
    });
  });

  it("turns sign-up on only when the setting says so", () => {
    const readSignUpSetting = (setting: string) =>
      readConfiguration({
        VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
        VITE_MEDPLUM_PROJECT_IDENTIFIER: "synthetic-project",
        VITE_SIGN_UP_ENABLED: setting,
      }).isSignUpEnabled;

    expect(readSignUpSetting("true")).toBe(true);
    expect(readSignUpSetting("false")).toBe(false);
  });

  it("leaves sign-up off when its setting is blank", () => {
    expect(
      readConfiguration({
        VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
        VITE_MEDPLUM_PROJECT_IDENTIFIER: "synthetic-project",
        VITE_SIGN_UP_ENABLED: "",
      }).isSignUpEnabled,
    ).toBe(false);
  });

  it("names a sign-up setting that is neither true nor false", () => {
    expect(() =>
      readConfiguration({
        VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
        VITE_MEDPLUM_PROJECT_IDENTIFIER: "synthetic-project",
        VITE_SIGN_UP_ENABLED: "sometimes",
      }),
    ).toThrow(/VITE_SIGN_UP_ENABLED/);
  });

  it("turns the password reset on only when the setting says so", () => {
    const readPasswordResetSetting = (setting: string | undefined) =>
      readConfiguration({
        VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
        VITE_MEDPLUM_PROJECT_IDENTIFIER: "synthetic-project",
        VITE_PASSWORD_RESET_ENABLED: setting,
      }).isPasswordResetEnabled;

    expect(readPasswordResetSetting("true")).toBe(true);
    expect(readPasswordResetSetting("false")).toBe(false);
    expect(readPasswordResetSetting("")).toBe(false);
    expect(() => readPasswordResetSetting("sometimes")).toThrow(
      /VITE_PASSWORD_RESET_ENABLED/,
    );
  });

  it("reads the reCAPTCHA site key, and has none when its setting is blank or missing", () => {
    const readRecaptchaSiteKey = (setting: string | undefined) =>
      readConfiguration({
        VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
        VITE_MEDPLUM_PROJECT_IDENTIFIER: "synthetic-project",
        VITE_RECAPTCHA_SITE_KEY: setting,
      }).recaptchaSiteKey;

    expect(readRecaptchaSiteKey("synthetic-site-key")).toBe(
      "synthetic-site-key",
    );
    expect(readRecaptchaSiteKey("")).toBeUndefined();
    expect(readRecaptchaSiteKey(undefined)).toBeUndefined();
  });

  it("reads every demo patient from the demo setting", () => {
    expect(readDemoPatients(JSON.stringify(DEMO_PATIENTS))).toEqual(
      DEMO_PATIENTS,
    );
  });

  it("lists no demo patient when the demo setting is blank or missing", () => {
    expect(readDemoPatients("")).toEqual([]);
    expect(readDemoPatients(undefined)).toEqual([]);
  });

  it.each([
    ["is not JSON", "Eleanor Walsh"],
    ["is not a list", JSON.stringify(DEMO_PATIENTS[0])],
    ["is an empty list", "[]"],
    [
      "has a patient with no password",
      JSON.stringify([{ ...DEMO_PATIENTS[0], password: undefined }]),
    ],
    [
      "has a patient with an empty password",
      JSON.stringify([{ ...DEMO_PATIENTS[0], password: "" }]),
    ],
    [
      "has a patient with an empty name",
      JSON.stringify([{ ...DEMO_PATIENTS[0], name: "" }]),
    ],
    [
      "has a patient whose email is not an email",
      JSON.stringify([{ ...DEMO_PATIENTS[0], email: "Eleanor Walsh" }]),
    ],
    [
      "has a patient with no sources",
      JSON.stringify([{ ...DEMO_PATIENTS[0], sources: [] }]),
    ],
  ])("names a demo setting that %s", (_, setting) => {
    expect(() => readDemoPatients(setting)).toThrow(/VITE_DEMO_PATIENTS/);
  });

  it("names every missing or empty value at once", () => {
    const readIncompleteConfiguration = () =>
      readConfiguration({ VITE_MEDPLUM_PROJECT_IDENTIFIER: "" });

    expect(readIncompleteConfiguration).toThrow(/VITE_MEDPLUM_SERVER_ADDRESS/);
    expect(readIncompleteConfiguration).toThrow(
      /VITE_MEDPLUM_PROJECT_IDENTIFIER/,
    );
  });
});
