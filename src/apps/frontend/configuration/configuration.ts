import { z } from "zod";

import type { DemoPatient } from "../types";
import { demoPatientListSchema } from "./demo-patients";

const treatBlankAsUnset = (value: unknown) =>
  value === "" ? undefined : value;

const configurationSchema = z.object({
  VITE_MEDPLUM_SERVER_ADDRESS: z.url(),
  VITE_MEDPLUM_PROJECT_IDENTIFIER: z.string().min(1),
  VITE_SIGN_UP_ENABLED: z.preprocess(
    treatBlankAsUnset,
    z.stringbool().optional(),
  ),
  VITE_PASSWORD_RESET_ENABLED: z.preprocess(
    treatBlankAsUnset,
    z.stringbool().optional(),
  ),
  VITE_RECAPTCHA_SITE_KEY: z.preprocess(
    treatBlankAsUnset,
    z.string().optional(),
  ),
  VITE_DEMO_PATIENTS: z.preprocess(
    treatBlankAsUnset,
    demoPatientListSchema.optional(),
  ) satisfies z.ZodType<DemoPatient[] | undefined>,
});

export const readConfiguration = (environment: unknown) => {
  const parsedEnvironment = configurationSchema.safeParse(environment);
  if (!parsedEnvironment.success) {
    throw new Error(
      `The configuration is incomplete. Copy .env.example to .env.local and fill it in.\n${z.prettifyError(parsedEnvironment.error)}`,
    );
  }
  return {
    medplumServerAddress: parsedEnvironment.data.VITE_MEDPLUM_SERVER_ADDRESS,
    medplumProjectIdentifier:
      parsedEnvironment.data.VITE_MEDPLUM_PROJECT_IDENTIFIER,
    isSignUpEnabled: parsedEnvironment.data.VITE_SIGN_UP_ENABLED ?? false,
    isPasswordResetEnabled:
      parsedEnvironment.data.VITE_PASSWORD_RESET_ENABLED ?? false,
    recaptchaSiteKey: parsedEnvironment.data.VITE_RECAPTCHA_SITE_KEY,
    demoPatients: parsedEnvironment.data.VITE_DEMO_PATIENTS ?? [],
  };
};

export const configuration = readConfiguration(import.meta.env);
