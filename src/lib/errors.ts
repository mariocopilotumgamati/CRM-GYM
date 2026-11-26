export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function publicError(error: unknown): { error: string; code: string; status: number } {
  if (error instanceof AppError) {
    return { error: error.message, code: error.code, status: error.status };
  }
  // Never return database messages, connection strings, stack traces or credentials.
  return {
    error: "No fue posible completar la operación. Verifica la conexión e inténtalo de nuevo.",
    code: "SERVICE_UNAVAILABLE",
    status: 503,
  };
}
