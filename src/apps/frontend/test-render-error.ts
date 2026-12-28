import type { Dosage } from "@medplum/fhirtypes";
import { HomerSimpson, type MockClient } from "@medplum/mock";
import { onTestFinished, vi } from "vitest";

import { createMedicationRequest } from "./test-medplum";

export const UNREADABLE_NAME_FAILURE = "Synthetic failure";

export const UNREADABLE_PRESCRIPTION_FAILURE = "is not iterable";

export const createPatientWithUnreadableName = () => {
  const reading = { isNameReadable: false };
  const patient = Object.defineProperty({ ...HomerSimpson }, "name", {
    get: () => {
      if (!reading.isNameReadable) {
        throw new Error(UNREADABLE_NAME_FAILURE);
      }
      return HomerSimpson.name;
    },
  });
  return { patient, reading };
};

export const createPrescriptionThatCannotBeDrawn = (medplum: MockClient) =>
  createMedicationRequest(medplum, "Synthetic amoxicillin", "2026-11-01", {
    dosageInstruction: {
      text: "Take one tablet by mouth",
    } as unknown as Dosage[],
  });

export const silenceExpectedRenderError = (expectedFailure: string) => {
  const writeError = console.error.bind(console);
  const isExpectedError = (value: unknown): boolean =>
    value instanceof Error &&
    (value.message.includes(expectedFailure) || isExpectedError(value.cause));
  const isReactBoundaryReport = (value: unknown) =>
    String(value).startsWith("The above error occurred in the");
  const keepFromReport = (event: ErrorEvent) => {
    if (isExpectedError(event.error)) {
      event.preventDefault();
    }
  };
  vi.spyOn(console, "error").mockImplementation((...messages: unknown[]) => {
    if (
      !messages.some(isExpectedError) &&
      !isReactBoundaryReport(messages[0])
    ) {
      writeError(...messages);
    }
  });
  window.addEventListener("error", keepFromReport);
  onTestFinished(() => window.removeEventListener("error", keepFromReport));
};
