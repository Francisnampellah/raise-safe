const encoder = new TextEncoder();

const toBase64 = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));

export async function hashPassword(password: string, salt: string = crypto.randomUUID()) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 310_000 },
    key,
    256,
  );
  return `${salt}:${toBase64(derived)}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = await hashPassword(password, salt);
  return actual === stored;
}

export async function hashToken(token: string) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return toBase64(hash);
}
