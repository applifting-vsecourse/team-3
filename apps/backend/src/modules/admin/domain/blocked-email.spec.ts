import { blockedEmail } from './blocked-email';

const base = {
  reasonKind: 'spam' as const,
  reason: 'Odkazy na investiční web.',
  upcoming: 'cancel' as const,
  upcomingCount: 2,
  frontendUrl: 'https://hobbyhub.test',
};

describe('blockedEmail (#71, Figma S-02b)', () => {
  it('says the account is blocked and why, the kind first', () => {
    const { subject, email } = blockedEmail(base);

    expect(subject).toBe('Tvůj účet na HobbyHubu je zablokovaný');
    expect(email.quote).toEqual({
      label: 'Důvod',
      text: 'Spam nebo podvod – Odkazy na investiční web.',
    });
    expect(email.action.url).toBe('https://hobbyhub.test/');
  });

  it('what became of the upcoming events: cancelled, or hidden', () => {
    expect(blockedEmail(base).email.paragraphs[1]).toContain('zrušené');
    expect(
      blockedEmail({ ...base, upcoming: 'deactivate' }).email.paragraphs[1],
    ).toContain('skryté');
  });

  it('nothing about events when there were none', () => {
    expect(
      blockedEmail({ ...base, upcomingCount: 0 }).email.paragraphs,
    ).toHaveLength(1);
  });
});
