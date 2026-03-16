export class AppError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.hint = options.hint ?? "";
  }
}

export function toAppError(error) {
  if (error instanceof AppError) {
    return error;
  }

  return new AppError("E_INTERNAL", error?.message ?? "Unknown error");
}
