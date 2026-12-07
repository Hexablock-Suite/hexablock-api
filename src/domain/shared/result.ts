// An expected failure travels as a value, never as an exception (decision 11
// of docs/architecture/classes.md).
export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

// The value of a Result that fails only through a defect of the code, such
// as a fixed constant or a count that the code builds. A failed Result throws
// the RangeError that defectOf builds from the code of the broken rule. The
// caller writes the message, so the helper takes no text (decision 11).
export function valueOrThrow<T, E>(result: Result<T, E>, defectOf: (problem: E) => RangeError): T {
  if (!result.ok) {
    throw defectOf(result.error);
  }
  return result.value;
}
