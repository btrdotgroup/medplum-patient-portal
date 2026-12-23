import {
  isGone,
  isNotFound,
  OperationOutcomeError,
  type MedplumClient,
} from "@medplum/core";
import type { OperationOutcome } from "@medplum/fhirtypes";

import { configuration } from "../../configuration";
import constant from "../../constants";
import {
  EXTERNAL_SIGN_IN_REFUSALS,
  LINK_PROBLEM_BY_REFUSAL,
  PASSWORD_RESET_LINK_PROBLEM,
  type PasswordResetLinkProblem,
} from "../../constants/password-reset";
import {
  AsynchronousOperationError,
  ServiceResponse,
  UnusableResetLinkError,
  type RequestPasswordResetParameters,
  type ResetPasswordParameters,
} from "../../types";
import AuthenticationService from "../authentication/authentication.service";
import MedplumService from "../medplum/medplum.service";
import RecaptchaService from "../recaptcha/recaptcha.service";

const REQUEST_RESET_PATH = "auth/resetpassword";
const SET_PASSWORD_PATH = "auth/setpassword";

export default class PasswordResetService extends MedplumService {
  private readonly authenticationService: AuthenticationService;

  private readonly recaptchaService = new RecaptchaService();

  cancelRecaptchaProof = this.recaptchaService.cancelProof;

  constructor(medplumClient: MedplumClient) {
    super(medplumClient);
    this.authenticationService = new AuthenticationService(medplumClient);
  }

  requestPasswordReset = async ({
    email,
  }: RequestPasswordResetParameters): Promise<ServiceResponse<void>> => {
    const recaptchaProof = await this.recaptchaService.createProof();
    try {
      await this.sendOnce(REQUEST_RESET_PATH, {
        email,
        projectId: configuration.medplumProjectIdentifier,
        sendEmail: false,
        ...recaptchaProof,
      });
    } catch (thrown) {
      throw PasswordResetService.isExternalSignInRefusal(thrown)
        ? new AsynchronousOperationError(
            constant.PASSWORD_RESET_UNAVAILABLE_ERROR,
          )
        : thrown;
    }
    return new ServiceResponse<void>();
  };

  resetPassword = async ({
    password,
    passwordResetLink: { identifier, secret },
  }: ResetPasswordParameters): Promise<ServiceResponse<void>> => {
    try {
      await this.sendOnce(SET_PASSWORD_PATH, {
        id: identifier,
        secret,
        password,
      });
    } catch (thrown) {
      const problem = PasswordResetService.findLinkProblem(thrown);
      throw problem
        ? new UnusableResetLinkError(
            problem,
            AsynchronousOperationError.fromUnknown(
              thrown,
              constant.DEFAULT_ERROR_MESSAGE,
            ),
          )
        : thrown;
    }
    if (this.medplumClient.getActiveLogin()) {
      await this.authenticationService.signOutWithTimeLimit();
    }
    return new ServiceResponse<void>();
  };

  private async sendOnce(path: string, body: object): Promise<void> {
    await this.medplumClient.post(
      path,
      body,
      undefined,
      MedplumService.sentOnceRequestOptions,
    );
  }

  private static isExternalSignInRefusal(thrown: unknown): boolean {
    return (
      thrown instanceof OperationOutcomeError &&
      PasswordResetService.listRefusals(thrown.outcome).some((refusal) =>
        EXTERNAL_SIGN_IN_REFUSALS.includes(refusal),
      )
    );
  }

  private static findLinkProblem(
    thrown: unknown,
  ): PasswordResetLinkProblem | undefined {
    if (!(thrown instanceof OperationOutcomeError)) {
      return undefined;
    }
    const { outcome } = thrown;
    if (isNotFound(outcome) || isGone(outcome)) {
      return PASSWORD_RESET_LINK_PROBLEM.INCORRECT;
    }
    return PasswordResetService.listRefusals(outcome)
      .map((refusal) => LINK_PROBLEM_BY_REFUSAL.get(refusal))
      .find((problem) => problem !== undefined);
  }

  private static listRefusals(outcome: OperationOutcome): string[] {
    return (outcome.issue ?? []).flatMap(({ details }) => details?.text ?? []);
  }
}
