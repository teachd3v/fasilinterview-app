// Drizzle membungkus error D1 di `cause`, jadi telusuri seluruh rantai untuk menemukan pelanggaran UNIQUE.
export function isUniqueViolation(e: unknown): boolean {
  for (let err = e as { message?: string; cause?: unknown } | undefined, i = 0; err && i < 5; i++) {
    if (String(err.message ?? err).includes('UNIQUE constraint failed')) return true;
    err = err.cause as typeof err;
  }
  return false;
}
