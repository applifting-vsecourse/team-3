import { Button, Heading, Section, Text } from 'react-email';
import * as React from 'react';
import { EmailLayout } from './layout';

export interface ConfirmEmailChangeProps {
  newEmail: string;
  url: string;
}

/**
 * To the account's current address before its e-mail changes (QA-A291, OWASP: tell the
 * original address and confirm there, as Google, GitHub and Discord). Only after this click
 * does the new address get its own verification; a stolen session alone can't move the account.
 */
export const ConfirmEmailChange = ({
  newEmail,
  url,
}: ConfirmEmailChangeProps): React.JSX.Element => (
  <EmailLayout
    preview={`Potvrď změnu e-mailu na ${newEmail}.`}
    footnote="E-mail si neměníš? Na odkaz neklepej, nic se nezmění. Pro jistotu si v HobbyHubu změň heslo."
  >
    <Heading className="text-2xl font-bold text-[#14201a] m-0">
      Změnit e-mail?
    </Heading>
    <Text className="text-[#14201a] text-base leading-6 mt-4">
      V HobbyHubu někdo požádal o změnu e-mailu tvého účtu na{' '}
      <strong>{newEmail}</strong>. Jestli jsi to ty, potvrď to tlačítkem. Pak
      přijde ověřovací odkaz na novou adresu a do té doby platí tahle.
    </Text>
    <Section className="text-center my-8">
      <Button
        href={url}
        className="bg-[#b9f53c] text-[#14201a] border border-solid border-[#265212] font-semibold rounded-lg px-6 py-3"
      >
        Potvrdit změnu
      </Button>
    </Section>
    <Text className="text-[#505e56] text-sm leading-5">
      Kdyby tlačítko nefungovalo, zkopíruj si do prohlížeče tento odkaz. Platí
      24 hodin.
    </Text>
    <Text className="text-[#14201a] underline text-sm break-all">{url}</Text>
  </EmailLayout>
);

export default ConfirmEmailChange;
