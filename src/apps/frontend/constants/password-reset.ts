export const PASSWORD_RESET_LINK_PROBLEM = {
  EXPIRED: "expired",
  INCORRECT: "incorrect",
  MISSING: "missing",
  USED: "used",
} as const;

export type PasswordResetLinkProblem =
  (typeof PASSWORD_RESET_LINK_PROBLEM)[keyof typeof PASSWORD_RESET_LINK_PROBLEM];

export const LINK_PROBLEM_BY_REFUSAL: ReadonlyMap<
  string,
  PasswordResetLinkProblem
> = new Map([
  ["Already used", PASSWORD_RESET_LINK_PROBLEM.USED],
  ["Expired", PASSWORD_RESET_LINK_PROBLEM.EXPIRED],
  ["Incorrect secret", PASSWORD_RESET_LINK_PROBLEM.INCORRECT],
  ["Invalid request ID", PASSWORD_RESET_LINK_PROBLEM.INCORRECT],
  ["Invalid request type", PASSWORD_RESET_LINK_PROBLEM.INCORRECT],
]);

export const EXTERNAL_SIGN_IN_REFUSALS: readonly string[] = [
  "Cannot reset password for external auth. Contact your system administrator.",
  "Failed to construct URL for the domain",
];
