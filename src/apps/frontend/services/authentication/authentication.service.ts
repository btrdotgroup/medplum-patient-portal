import {
  OperationOutcomeError,
  unauthorizedTokenExpired,
  type NewUserRequest,
  type ProfileResource,
} from "@medplum/core";

import { configuration } from "../../configuration";
import constant from "../../constants";
import { RESOURCE_TYPE } from "../../constants/fhir";
import {
  AsynchronousOperationError,
  IncompleteSignUpError,
  ServiceResponse,
  type SignUpParameters,
} from "../../types";
import { replaceStorageItem, writeLastActivity } from "../../utilities";
import MedplumService from "../medplum/medplum.service";
import RecaptchaService from "../recaptcha/recaptcha.service";

const TOKEN_LIFETIME_IN_SECONDS = 60 * 60;
const TOKEN_END_ROUNDING_IN_SECONDS = 1;
const SHORTEST_TOKEN_LIFETIME_IN_MILLISECONDS =
  (TOKEN_LIFETIME_IN_SECONDS - TOKEN_END_ROUNDING_IN_SECONDS) * 1000;
const SIGN_OUT_TIME_LIMIT_IN_MILLISECONDS = 5 * 1000;

class DeviceClockError extends AsynchronousOperationError {}

const isAborted = (thrown: unknown): boolean =>
  thrown instanceof DOMException && thrown.name === "AbortError";

const createExchangeError = (
  thrown: unknown,
  exchangeStartedAt: number,
): unknown => {
  if (!(thrown instanceof OperationOutcomeError)) {
    return thrown;
  }
  if (thrown.outcome === unauthorizedTokenExpired) {
    const couldExpireOnTheWay =
      Date.now() - exchangeStartedAt >= SHORTEST_TOKEN_LIFETIME_IN_MILLISECONDS;
    return couldExpireOnTheWay
      ? new AsynchronousOperationError(constant.DEFAULT_ERROR_MESSAGE)
      : new DeviceClockError(constant.DEVICE_CLOCK_ERROR);
  }
  return thrown.cause
    ? new AsynchronousOperationError(constant.DEFAULT_ERROR_MESSAGE, {
        cause: thrown.cause,
      })
    : thrown;
};

const describeUnfinishedSignUp = (
  thrown: unknown,
): AsynchronousOperationError =>
  thrown instanceof DeviceClockError
    ? new AsynchronousOperationError(constant.INCOMPLETE_SIGN_UP_CLOCK_ERROR)
    : AsynchronousOperationError.fromUnknown(
        thrown,
        constant.DEFAULT_ERROR_MESSAGE,
      );

export default class AuthenticationService extends MedplumService {
  private readonly recaptchaService = new RecaptchaService();

  cancelRecaptchaProof = this.recaptchaService.cancelProof;

  isRecaptchaInPage = this.recaptchaService.isInPage;

  loadRecaptcha = this.recaptchaService.load;

  restoreSession = async (): Promise<void> => {
    await this.medplumClient.getInitPromise();
    try {
      await this.medplumClient.getProfileAsync();
    } catch {
      // Medplum logs why the stored session failed; an expired or unreachable session only means the patient signs in again.
    }
  };

  signIn = async (
    email: string,
    password: string,
  ): Promise<ServiceResponse<ProfileResource>> => {
    this.endUnfinishedSignIn();
    return this.startSession(email, password, Date.now());
  };

  signUp = async (
    parameters: SignUpParameters,
  ): Promise<ServiceResponse<ProfileResource>> => {
    this.endUnfinishedSignIn();
    const requestedAt = Date.now();
    const loginIdentifier =
      parameters.loginIdentifier ?? (await this.createUser(parameters));
    try {
      return await this.createPatientAndSignIn(
        parameters,
        loginIdentifier,
        requestedAt,
      );
    } catch (thrown) {
      throw new IncompleteSignUpError(
        loginIdentifier,
        describeUnfinishedSignUp(thrown),
      );
    }
  };

  signOut = async (): Promise<ServiceResponse<void>> => {
    if (!this.isPatientSignOutRecorded()) {
      replaceStorageItem(
        localStorage,
        constant.PATIENT_SIGN_OUT_STORAGE_KEY,
        "true",
      );
    }
    const accessToken = this.medplumClient.getAccessToken();
    try {
      await this.medplumClient.signOut();
    } catch (error) {
      // The session must end on this device even when the server cannot be reached to revoke it.
      console.error(error);
      this.endSession(accessToken);
    }
    return new ServiceResponse<void>();
  };

  signOutWithTimeLimit = async (): Promise<ServiceResponse<void>> => {
    const accessToken = this.medplumClient.getAccessToken();
    try {
      await this.medplumClient.post(
        this.medplumClient.getLogoutUrl(),
        {},
        undefined,
        { signal: AbortSignal.timeout(SIGN_OUT_TIME_LIMIT_IN_MILLISECONDS) },
      );
    } catch (error) {
      console.error(error);
    } finally {
      this.endSession(accessToken);
    }
    return new ServiceResponse<void>();
  };

  isPatientSignOutRecorded = (): boolean =>
    localStorage.getItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY) !== null;

  watchPatientSignOut = (onChange: () => void): (() => void) => {
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  };

  private endUnfinishedSignIn() {
    if (
      this.medplumClient.getAccessToken() !== undefined ||
      !this.medplumClient.getActiveLogin()
    ) {
      this.medplumClient.clearActiveLogin();
    }
  }

  private endSession(accessToken: string | undefined) {
    if (this.medplumClient.getAccessToken() === accessToken) {
      this.medplumClient.clear();
    }
  }

  private async startSession(
    email: string,
    password: string,
    requestedAt: number,
  ): Promise<ServiceResponse<ProfileResource>> {
    const loginResponse = await this.medplumClient.startLogin({
      email,
      password,
      projectId: configuration.medplumProjectIdentifier,
      resourceType: RESOURCE_TYPE.PATIENT,
    });
    return this.exchangeCode(loginResponse.code, requestedAt);
  }

  private async createUser({
    email,
    firstName,
    lastName,
    password,
  }: SignUpParameters): Promise<string> {
    const newUser: NewUserRequest = {
      email,
      firstName,
      lastName,
      password,
      projectId: configuration.medplumProjectIdentifier,
    };
    const recaptchaProof = await this.recaptchaService.createProof();
    const userResponse = await (recaptchaProof
      ? this.medplumClient.startNewUser(
          { ...newUser, ...recaptchaProof },
          MedplumService.sentOnceRequestOptions,
        )
      : this.medplumClient.startNewUser(newUser));
    return userResponse.login;
  }

  private async createPatientAndSignIn(
    { email, password }: SignUpParameters,
    loginIdentifier: string,
    requestedAt: number,
  ): Promise<ServiceResponse<ProfileResource>> {
    try {
      const patientResponse = await this.medplumClient.startNewPatient({
        login: loginIdentifier,
        projectId: configuration.medplumProjectIdentifier,
      });
      return await this.exchangeCode(patientResponse.code, requestedAt);
    } catch (thrown) {
      if (this.isPatientAlreadyCreated(thrown)) {
        return this.startSession(email, password, requestedAt);
      }
      throw thrown;
    }
  }

  private isPatientAlreadyCreated(thrown: unknown): boolean {
    return (
      thrown instanceof OperationOutcomeError &&
      (thrown.outcome.issue ?? []).some(
        (issue) => issue.details?.text === constant.LOGIN_HAS_MEMBERSHIP_REASON,
      )
    );
  }

  private async exchangeCode(
    code: string | undefined,
    requestedAt: number,
  ): Promise<ServiceResponse<ProfileResource>> {
    if (!code) {
      throw new AsynchronousOperationError(
        constant.UNSUPPORTED_SIGN_IN_STEP_ERROR,
      );
    }
    writeLastActivity(requestedAt);
    const exchangeStartedAt = Date.now();
    try {
      const profile = await this.medplumClient.processCode(code);
      localStorage.removeItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY);
      return new ServiceResponse(profile);
    } catch (error) {
      if (!isAborted(error)) {
        this.medplumClient.clear();
      }
      throw createExchangeError(error, exchangeStartedAt);
    }
  }
}
