/** Dates of field tests are compared as text, so only the form YYYY-MM-DD of a real day is accepted. */
export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
