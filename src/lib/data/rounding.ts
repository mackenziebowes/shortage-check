const FLOAT_VIEW = new DataView(new ArrayBuffer(8));

/**
 * Match Python 3.12+ built-in sum() for floats, which uses Neumaier
 * compensated summation.
 */
export function pySum(values: Iterable<number>): number {
  let result = 0;
  let compensation = 0;
  for (const value of values) {
    const next = result + value;
    if (Math.abs(result) >= Math.abs(value)) {
      compensation += result - next + value;
    } else {
      compensation += value - next + result;
    }
    result = next;
  }
  return result + compensation;
}

function pow10BigInt(power: number): bigint {
  return 10n ** BigInt(power);
}

/**
 * Round a number the way Python's built-in round() does: round to the nearest
 * value at the requested number of decimal places, with exact ties going to
 * the even digit (using the exact binary value of the double).
 */
export function pythonRound(value: number, digits = 0): number {
  if (!Number.isFinite(value)) {
    throw new RangeError("cannot round a non-finite number");
  }
  if (value === 0) {
    return value;
  }

  const negative = value < 0;
  const abs = negative ? -value : value;

  FLOAT_VIEW.setFloat64(0, abs, false);
  const hi = FLOAT_VIEW.getUint32(0, false);
  const lo = FLOAT_VIEW.getUint32(4, false);
  const exponentBits = (hi >>> 20) & 0x7ff;
  const fraction = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);

  let mantissa: bigint;
  let exponent: number;
  if (exponentBits === 0) {
    mantissa = fraction;
    exponent = -1022 - 52;
  } else {
    mantissa = (1n << 52n) | fraction;
    exponent = exponentBits - 1023 - 52;
  }

  let numerator = mantissa;
  let denominator = 1n;
  if (exponent >= 0) {
    numerator <<= BigInt(exponent);
  } else {
    denominator <<= BigInt(-exponent);
  }

  if (digits >= 0) {
    numerator *= pow10BigInt(digits);
  } else {
    denominator *= pow10BigInt(-digits);
  }

  let quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const twiceRemainder = remainder * 2n;
  if (
    twiceRemainder > denominator ||
    (twiceRemainder === denominator && quotient % 2n !== 0n)
  ) {
    quotient += 1n;
  }

  let text = quotient.toString();
  if (digits > 0) {
    const padded = text.padStart(digits + 1, "0");
    text = `${padded.slice(0, -digits)}.${padded.slice(-digits)}`;
  } else if (digits < 0) {
    text += "0".repeat(-digits);
  }
  const rounded = Number(text);
  return negative ? -rounded : rounded;
}
