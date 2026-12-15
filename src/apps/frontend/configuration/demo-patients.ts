import { z } from "zod";

const demoPatientSchema = z.object({
  name: z.string().min(1),
  journey: z.string().min(1),
  record: z.string().min(1),
  sources: z.array(z.string().min(1)).min(1),
  email: z.email(),
  password: z.string().min(1),
});

export const demoPatientListSchema = z
  .string()
  .transform((value, context) => {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      context.addIssue({
        code: "custom",
        message: "Must be a JSON list of demo patients",
      });
      return z.NEVER;
    }
  })
  .pipe(z.array(demoPatientSchema).min(1));
