// Raise Safe does not guess a location-specific emergency number. A deployment can
// supply one (digits, +, spaces) through EXPO_PUBLIC_EMERGENCY_NUMBER; without it the
// urgent-help UI only tells the parent to call their local emergency service.
const raw = process.env.EXPO_PUBLIC_EMERGENCY_NUMBER?.trim() ?? '';

export const EMERGENCY_NUMBER = /^[+\d][\d\s-]{1,18}$/.test(raw) ? raw : '';
export const emergencyTelUrl = EMERGENCY_NUMBER ? `tel:${EMERGENCY_NUMBER.replace(/[\s-]/g, '')}` : '';
