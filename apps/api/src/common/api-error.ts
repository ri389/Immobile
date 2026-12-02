import { HttpException, HttpStatus } from "@nestjs/common";

const ERROR_NAMES: Record<number, string> = {
  400: "Bad Request",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  413: "Payload Too Large",
  415: "Unsupported Media Type",
  422: "Unprocessable Entity",
};

/**
 * Erreur au format commun de l'API : { statusCode, error, code, message, ...détails }.
 * `code` est stable et sert au site pour choisir le message traduit.
 */
export function apiError(status: HttpStatus, code: string, message: string, details: Record<string, unknown> = {}) {
  return new HttpException(
    { statusCode: status, error: ERROR_NAMES[status] ?? "Error", code, message, ...details },
    status,
  );
}

/** Violation d'une contrainte d'unicité PostgreSQL (code 23505), éventuellement enveloppée par drizzle. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const candidates = [error, (error as { cause?: unknown })?.cause];
  return candidates.some((e) => {
    const pg = e as { code?: string; constraint?: string } | undefined;
    return pg?.code === "23505" && (!constraint || pg.constraint === constraint);
  });
}
