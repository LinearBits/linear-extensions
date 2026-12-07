const formats = new Map<string, Intl.NumberFormat>();

function numberFormat(minDigits: number, maxDigits: number): Intl.NumberFormat {
  const key = `${minDigits}:${maxDigits}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
    });
    formats.set(key, format);
  }
  return format;
}

/** A figure with the viewer's digit grouping, as `toLocaleString()` shows it. */
export const formatNumber = (value: number): string => numberFormat(0, 3).format(value + 0);

/** A figure with exactly `digits` decimals in the viewer's locale; never "-0". */
export const formatFixed = (value: number, digits: number): string =>
  numberFormat(digits, digits).format(value + 0);

/** "1 term", "3 terms": a count with the noun that agrees with it. */
export function countOf(count: number, one: string, many = `${one}s`): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}
