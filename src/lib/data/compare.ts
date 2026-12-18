function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Copy a dataset without meta.generated_at, for content comparisons. */
export function withoutGeneratedAt(value: unknown): unknown {
  if (!isPlainObject(value)) {
    return value;
  }
  const copy: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === "meta" && isPlainObject(child)) {
      const metaCopy: Record<string, unknown> = {};
      for (const [metaKey, metaValue] of Object.entries(child)) {
        if (metaKey !== "generated_at") {
          metaCopy[metaKey] = metaValue;
        }
      }
      copy[key] = metaCopy;
    } else {
      copy[key] = child;
    }
  }
  return copy;
}

export function deepEqualJson(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== typeof b) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqualJson(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) {
      return false;
    }
    for (const key of keysA) {
      if (!Object.hasOwn(b, key) || !deepEqualJson(a[key], b[key])) {
        return false;
      }
    }
    return true;
  }
  return false;
}

export function sameDatasetContent(previous: unknown, next: unknown): boolean {
  return deepEqualJson(withoutGeneratedAt(previous), withoutGeneratedAt(next));
}

export interface WriteDecision {
  write: boolean;
  text: string;
  unchanged: boolean;
}

export function decideWrite(
  previousText: string | null,
  nextData: unknown,
): WriteDecision {
  if (previousText !== null) {
    try {
      const previous = JSON.parse(previousText) as unknown;
      if (sameDatasetContent(previous, nextData)) {
        return { write: false, text: previousText, unchanged: true };
      }
    } catch {
      // Invalid previous JSON is replaced.
    }
  }
  return {
    write: true,
    text: JSON.stringify(nextData),
    unchanged: false,
  };
}

export function formatGeneratedAt(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "+00:00");
}
