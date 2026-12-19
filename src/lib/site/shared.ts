export function requireValue<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Missing ${label}`);
  }
  return value;
}

export function lastOf<T>(
  items: ReadonlyArray<T> | undefined,
  label: string,
): T {
  if (!items || items.length === 0) throw new Error(`Missing ${label}`);
  return items[items.length - 1] as T;
}
