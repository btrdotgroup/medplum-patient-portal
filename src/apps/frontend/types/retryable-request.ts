import type { AsynchronousOperationError } from "./asynchronous-operation";
import type { Nullable } from "./common";

export interface RetryableRequest {
  error: Nullable<AsynchronousOperationError>;
  retry: () => Promise<unknown>;
}
