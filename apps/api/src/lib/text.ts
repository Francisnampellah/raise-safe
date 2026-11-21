/**
 * Long dashes are a giveaway that a machine wrote the message. Replace them with a comma so the text reads like a
 * person typing. Applied to every message the coach writes, whatever the model produced.
 */
export function plainDashes(text: string): string {
  return text
    .replace(/\s*[\u2014\u2015]\s*/g, ', ')
    .replace(/\s+\u2013\s+/g, ', ')
    .replace(/,\s*,/g, ',')
    .replace(/\s+,/g, ',');
}
