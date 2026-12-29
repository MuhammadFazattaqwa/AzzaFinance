export class DomainError extends Error {}
export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DomainError(message);
}
