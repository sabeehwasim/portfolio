/** "$68", or "$68.50" when there are cents. */
export function formatPrice(cents: number): string {
  const dollars = cents / 100;
  return `$${cents % 100 === 0 ? dollars.toLocaleString("en-US") : dollars.toFixed(2)}`;
}
