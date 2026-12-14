export type AstroErrorCode =
  | 'INVALID_LOCAL_TIME'
  | 'INVALID_TIME_ZONE'
  | 'INVALID_COORDINATES'
  | 'DATE_OUT_OF_RANGE';

/** Error de entrada del motor: el llamador puede mapear `code` a un mensaje para el usuario. */
export class AstroInputError extends Error {
  readonly code: AstroErrorCode;

  constructor(code: AstroErrorCode, message: string) {
    super(message);
    this.name = 'AstroInputError';
    this.code = code;
  }
}
