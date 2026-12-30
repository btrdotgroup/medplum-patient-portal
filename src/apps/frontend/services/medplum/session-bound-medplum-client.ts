import {
  MedplumClient,
  OperationOutcomeError,
  unauthorized,
  type MedplumClientOptions,
} from "@medplum/core";

const UNAUTHORIZED_STATUS = 401;

const joinSignals = (
  sessionSignal: AbortSignal,
  requestSignal: AbortSignal | null | undefined,
): AbortSignal => {
  if (!requestSignal) {
    return sessionSignal;
  }
  const controller = new AbortController();
  for (const signal of [sessionSignal, requestSignal]) {
    const abort = () => controller.abort(signal.reason);
    if (signal.aborted) {
      abort();
    } else {
      signal.addEventListener("abort", abort);
    }
  }
  return controller.signal;
};

const keepReadableAfterSession = async (response: Response) =>
  new Response(await response.arrayBuffer(), response);

const reloadPage = (): Promise<never> => {
  window.location.reload();
  return new Promise(() => {});
};

export default class SessionBoundMedplumClient extends MedplumClient {
  declare private sessionController: AbortController | undefined;

  private pageReload?: Promise<never>;

  constructor(options: MedplumClientOptions) {
    super({
      ...options,
      fetch: (url: string, request: RequestInit) =>
        this.fetchInSession(url, request),
    });
  }

  override clearActiveLogin(): void {
    this.sessionController?.abort(
      new DOMException("The session has ended.", "AbortError"),
    );
    this.sessionController = undefined;
    super.clearActiveLogin();
  }

  override async wrappedFetch(
    url: string,
    options: RequestInit,
  ): Promise<Response> {
    const accessToken = this.getAccessToken();
    const response = await super.wrappedFetch(url, {
      ...options,
      signal: joinSignals(this.readSessionSignal(), options.signal),
    });
    return response.status === UNAUTHORIZED_STATUS &&
      !this.isStoredSession(accessToken)
      ? this.refuseOutsideSession(url)
      : response;
  }

  private async fetchInSession(
    url: string,
    request: RequestInit,
  ): Promise<Response> {
    if (request.signal) {
      return fetch(url, request);
    }
    request.signal = this.readSessionSignal();
    const response = await fetch(url, request);
    return response.ok ? response : keepReadableAfterSession(response);
  }

  private readSessionSignal(): AbortSignal {
    this.sessionController ??= new AbortController();
    return this.sessionController.signal;
  }

  private isStoredSession(accessToken: string | undefined): boolean {
    return (
      accessToken !== undefined &&
      accessToken === this.getActiveLogin()?.accessToken
    );
  }

  private async refuseOutsideSession(url: string): Promise<never> {
    const accessToken = this.getAccessToken();
    if (accessToken !== undefined && !this.isStoredSession(accessToken)) {
      if (!this.getActiveLogin()) {
        this.clearActiveLogin();
      } else if (url !== this.getLogoutUrl()) {
        this.pageReload ??= reloadPage();
        return this.pageReload;
      }
    }
    throw new OperationOutcomeError(unauthorized);
  }
}
