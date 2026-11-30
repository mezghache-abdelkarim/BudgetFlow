/** Exact two-decimal arithmetic for DTO values. Chart coordinates remain numbers. */
export type Money = string | number
const hundred = BigInt(100)
const zero = BigInt(0)
export function cents(value: Money): bigint {
  const text = typeof value === 'number' ? value.toFixed(2) : value
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) throw new Error('Invalid money value')
  const negative = text.startsWith('-')
  const [whole, fraction = ''] = text.replace(/^-/, '').split('.')
  const result = BigInt(whole) * hundred + BigInt(fraction.padEnd(2, '0'))
  return negative ? -result : result
}
export function moneyText(value: bigint): string {
  const absolute = value < zero ? -value : value
  return `${value < zero ? '-' : ''}${absolute / hundred}.${String(absolute % hundred).padStart(2, '0')}`
}
export function sumMoney(values: Money[]): string {
  return moneyText(
    values.reduce<bigint>((sum, value) => sum + cents(value), zero),
  )
}
export function subtractMoney(a: Money, b: Money): string {
  return moneyText(cents(a) - cents(b))
}
export function compareMoney(a: Money, b: Money): number {
  const difference = cents(a) - cents(b)
  return difference < zero ? -1 : difference > zero ? 1 : 0
}
export function absMoney(value: Money): string {
  const amount = cents(value)
  return moneyText(amount < zero ? -amount : amount)
}
export function currencyText(value: Money, currency: string): string {
  const amount = cents(value),
    absolute = amount < zero ? -amount : amount
  const whole = absolute / hundred
  const signedWhole = amount < zero ? (whole === zero ? -0 : -whole) : whole
  const fraction = String(absolute % hundred).padStart(2, '0')
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .formatToParts(signedWhole)
    .map((part) => (part.type === 'fraction' ? fraction : part.value))
    .join('')
}
