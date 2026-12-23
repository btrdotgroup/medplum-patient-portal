export interface LoadStatusPart {
  hasFailed: boolean;
  isAwaitingAnswer: boolean;
  isOutdated?: boolean;
  title: string;
}
