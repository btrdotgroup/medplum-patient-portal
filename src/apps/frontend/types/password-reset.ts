import type { PasswordResetLinkProblem } from "../constants/password-reset";
import { AsynchronousOperationError } from "./asynchronous-operation";

export interface PasswordResetLink {
  identifier: string;
  secret: string;
}

export interface RequestPasswordResetParameters {
  email: string;
}

export interface ResetPasswordParameters {
  password: string;
  passwordResetLink: PasswordResetLink;
}

export class UnusableResetLinkError extends AsynchronousOperationError {
  readonly problem: PasswordResetLinkProblem;

  constructor(
    problem: PasswordResetLinkProblem,
    reason: AsynchronousOperationError,
  ) {
    super(reason.message, { cause: reason.cause });
    this.problem = problem;
  }
}
