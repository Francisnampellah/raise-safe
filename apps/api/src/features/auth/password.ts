const encoder = new TextEncoder();

const toBase64 = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));

export async function hashToken(token: string) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return toBase64(hash);
}
