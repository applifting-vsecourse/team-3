import { Button, Heading, Section, Text } from 'react-email';
import * as React from 'react';
import { EmailLayout } from './layout';

export interface ChangeEmailProps {
  url: string;
  /** The address the account is to move to. */
  newEmail: string;
  /** `confirm`: to the old address, before anything changes; `verify`: to the new one. */
  step: 'confirm' | 'verify';
}

// QA-A291: a change of the e-mail is confirmed on the old address first (OWASP ASVS V6.3, as
// Google and GitHub do), so a stolen session can't move the account away unnoticed; the new
// address then gets its own e-mail, not the sign-up's „Vítej v HobbyHubu“.
export const ChangeEmail = ({
  url,
  newEmail,
  step,
}: ChangeEmailProps): React.JSX.Element => (
  <EmailLayout
    preview={
      step === 'confirm'
        ? `Chceš změnit e-mail na ${newEmail}?`
        : 'Potvrď novou adresu.'
    }
    footnote={
      step === 'confirm'
        ? 'Nechceš nic měnit? Tenhle e-mail ignoruj a pro jistotu si změň heslo, adresa zůstane stejná.'
        : 'Změna nebyla od tebe? Tenhle e-mail klidně ignoruj.'
    }
  >
    <Heading className="text-2xl font-bold text-[#14201a] m-0">
      {step === 'confirm' ? 'Změna e-mailu' : 'Potvrď novou adresu'}
    </Heading>
    <Text className="text-[#14201a] text-base leading-6 mt-4">
      {step === 'confirm'
        ? `Ahoj, někdo chce u tvého účtu v HobbyHubu změnit e-mail na ${newEmail}. Jestli jsi to ty, potvrď to tlačítkem níže. Pak přijde ještě odkaz na novou adresu.`
        : `Ahoj, tohle je poslední krok změny e-mailu v HobbyHubu. Potvrď, že ${newEmail} patří tobě.`}
    </Text>
    <Section className="text-center my-8">
      <Button
        href={url}
        className="bg-[#b9f53c] text-[#14201a] border border-solid border-[#265212] font-semibold rounded-lg px-6 py-3"
      >
        {step === 'confirm' ? 'Potvrdit změnu' : 'Potvrdit adresu'}
      </Button>
    </Section>
    <Text className="text-[#14201a] underline text-sm break-all">{url}</Text>
  </EmailLayout>
);

export default ChangeEmail;
