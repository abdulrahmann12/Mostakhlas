/** The same rules as plain_text() in the database: أ/ا, ة/ه, ى/ي and Arabic digits are equal. */
export const latinDigits = (text: string) => text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
export const plainText = (text: string) => latinDigits(text).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652\u0640]/g, '');
const two = (n: number) => String(n).padStart(2, '0');
/** A date as the date fields and the API write it: 2026-03-09. */
export const isoDate = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
/** Today in Egypt, whatever the clock of this device is set to. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
