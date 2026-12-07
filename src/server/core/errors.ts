export type FailureStatus = 400 | 401 | 409 | 500;

/** An error whose message is safe to show the player. */
export class HttpError extends Error {
  readonly status: FailureStatus;

  constructor(status: FailureStatus, message: string) {
    super(message);
    this.status = status;
  }
}
