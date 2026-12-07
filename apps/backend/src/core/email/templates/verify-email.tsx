import { Button, Heading, Section, Text } from 'react-email';
import * as React from 'react';
import { EmailLayout } from './layout';

export interface VerifyEmailProps {
  url: string;
  /**
   * A new address of an existing account (QA-A291), after the old one confirmed the change:
   * no „Vítej“, which reads as somebody else's sign-up.
   */
  isNewAddress?: boolean;
}

// Czech and „ty“ like the app (DESIGN.md › Copy); the frame is the shared layout.
export const VerifyEmail = ({
  url,
  isNewAddress = false,
}: VerifyEmailProps): React.JSX.Element => (
  <EmailLayout
    preview="Odkaz platí 24 hodin."
    footnote="Tenhle e-mail ti nic neříká? Klidně ho ignoruj, dokud na odkaz neklepneš, nic se neověří."
  >
    <Heading className="text-2xl font-bold text-[#14201a] m-0">
      {isNewAddress ? 'Potvrď novou adresu' : 'Vítej v HobbyHubu'}
    </Heading>
    <Text className="text-[#14201a] text-base leading-6 mt-4">
      {isNewAddress
        ? 'Klepni na tlačítko a tahle adresa bude nový e-mail tvého účtu v HobbyHubu. Do té doby platí ta původní.'
        : 'Klepni na tlačítko a ověř si e-mailovou adresu. Pak se můžeš hlásit na akce a zakládat vlastní akce i skupiny.'}
    </Text>
    <Section className="text-center my-8">
      <Button
        href={url}
        className="bg-[#b9f53c] text-[#14201a] border border-solid border-[#265212] font-semibold rounded-lg px-6 py-3"
      >
        Ověřit e-mail
      </Button>
    </Section>
    <Text className="text-[#505e56] text-sm leading-5">
      Kdyby tlačítko nefungovalo, zkopíruj si do prohlížeče tento odkaz. Platí
      24 hodin.
    </Text>
    <Text className="text-[#14201a] underline text-sm break-all">{url}</Text>
  </EmailLayout>
);

export default VerifyEmail;
