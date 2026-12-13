import { Button, Heading, Section, Text } from 'react-email';
import * as React from 'react';
import { EmailLayout } from './layout';

export interface ExistingAccountProps {
  /** The page to ask for a new password on. */
  url: string;
}

// A sign-up on an address that has an account already (QA-A384): the password typed there is not
// taken, and the owner of the address hears how to get in, as GitHub and Google do. Whoever set
// the account up with someone else's address loses it once the owner sets a password.
export const ExistingAccount = ({
  url,
}: ExistingAccountProps): React.JSX.Element => (
  <EmailLayout
    preview="Účet s touhle adresou už máš."
    footnote="Registrace nebyla od tebe? Tenhle e-mail klidně ignoruj."
  >
    <Heading className="text-2xl font-bold text-[#14201a] m-0">
      Účet už máš
    </Heading>
    <Text className="text-[#14201a] text-base leading-6 mt-4">
      Ahoj, někdo se právě zkusil v HobbyHubu zaregistrovat s touhle adresou.
      Účet s ní už ale existuje, takže se nic nového nezaložilo a zadané heslo
      se nepoužilo.
    </Text>
    <Text className="text-[#14201a] text-base leading-6">
      Jestli šlo o tebe, nastav si nové heslo a přihlas se. Platit bude jen
      heslo, které si nastavíš tady.
    </Text>
    <Section className="text-center my-8">
      <Button
        href={url}
        className="bg-[#b9f53c] text-[#14201a] border border-solid border-[#265212] font-semibold rounded-lg px-6 py-3"
      >
        Nastavit nové heslo
      </Button>
    </Section>
    <Text className="text-[#14201a] underline text-sm break-all">{url}</Text>
  </EmailLayout>
);

export default ExistingAccount;
