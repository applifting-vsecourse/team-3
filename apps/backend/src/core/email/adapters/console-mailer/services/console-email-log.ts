/**
 * What ConsoleMailerAdapter writes to the log. Outside production the whole
 * e-mail, so a developer can click the link. In production the static
 * event omits the address, user-provided subjects and account links (#51).
 */
export const consoleEmailLog = (
  email: { to: string; subject: string; html: string },
  nodeEnv: string | undefined,
): string => {
  if (nodeEnv === 'production') {
    return JSON.stringify({ event: 'email_console_transport' });
  }
  const head = `To: ${email.to}\nSubject: ${email.subject}`;
  return `====== Email Sent ======\n${head}\nhtml:\n${email.html}\n========================`;
};
