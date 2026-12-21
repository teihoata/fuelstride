/** Maximum accepted workout file size: 25 MiB. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const FILE_IMPORT_ERROR_CODES = [
  'file_too_large',
  'malformed_file',
  'unsupported_file_type',
  'invalid_input',
] as const;
export type FileImportErrorCode = (typeof FILE_IMPORT_ERROR_CODES)[number];

/** Typed error thrown for every rejected workout file or invalid import option. */
export class FileImportError extends Error {
  readonly code: FileImportErrorCode;

  constructor(code: FileImportErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'FileImportError';
    this.code = code;
  }
}
