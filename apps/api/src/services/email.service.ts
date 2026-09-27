export type TransactionalEmailEnv = {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
};

type TransactionalEmail = {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
};

export async function sendTransactionalEmail(env: TransactionalEmailEnv, email: TransactionalEmail) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email.to],
      subject: email.subject,
      text: email.text,
      ...(email.replyTo ? { reply_to: email.replyTo } : {}),
    }),
  });
  return response.ok;
}
