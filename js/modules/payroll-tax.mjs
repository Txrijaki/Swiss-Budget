// Tax adapters return rappen and keep unknown and explicit zero distinct.
// A future remote implementation must obtain consent before making a request.
export const unavailableTax = () => ({ amount: null, status: 'unavailable' });

export function withholdingTax(source, extraPayment) {
  const amount = extraPayment ? source.extraTax : source.withholding;
  return amount === null ? unavailableTax() : { amount, status: 'manual' };
}

export function ordinaryTax(settings) {
  return settings?.ordinary === null || !settings
    ? unavailableTax()
    : { amount: settings.ordinary, status: 'manual' };
}

export function taxReserve(settings, month) {
  if (settings?.taxMode === 'withholding')
    return { amount: 0, status: 'exact' };
  const tax = ordinaryTax(settings);
  if (tax.amount === null) return tax;
  const annual = Math.max(0, tax.amount - (settings.credit ?? 0));
  // Allocate the residual rappen across the calendar year.
  const amount = Math.floor(annual / 12) + Number(month <= annual % 12);
  return { amount, status: tax.status };
}
