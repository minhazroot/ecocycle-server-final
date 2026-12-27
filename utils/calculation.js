export const toMoney = (x) =>
  Math.round((Number(x) + Number.EPSILON) * 100) / 100;
export const toWeight = (x) =>
  Math.round((Number(x) + Number.EPSILON) * 1000) / 1000;
export function fee(items, field) {
  return toMoney(
    items.reduce((n, i) => n + Number(i[field] || 0) * i.unitPrice, 0),
  );
}
export function splitValid(actual, recyclable, nonRecyclable) {
  return (
    [actual, recyclable, nonRecyclable].every(
      (x) => Number.isFinite(x) && x >= 0,
    ) &&
    Math.abs(toWeight(recyclable + nonRecyclable) - toWeight(actual)) < 0.0001
  );
}
