import { createFileRoute } from "@tanstack/react-router"

import { AccountDetails } from "@/features/auth/components/account/AccountDetails"
import { AccountForms } from "@/features/auth/components/account/AccountForms"
import { AccountSection } from "@/features/auth/components/account/AccountSection"
import { useSession } from "@/features/auth/hooks/useSession"
import { EmailPreferences } from "@/features/notifications/components/EmailPreferences"
import { ProfileLoading } from "@/features/profile/components/ProfileState"

import { SettingsPage } from "./-profil/SettingsPage"

export const Route = createFileRoute("/_ProtectedPages/profil/nastaveni")({
  component: SettingsRoute,
})

function SettingsRoute() {
  const { user } = useSession()
  // the protected layout lets only a signed-in user in; the session is cached by then
  return user ? (
    <SettingsPage
      key={user.id}
      viewerId={user.id}
      accountContent={(profile) => (
        <>
          <AccountDetails
            nickname={profile.nickname}
            name={profile.name}
            email={profile.email}
          />
          <AccountForms profile={profile} />
        </>
      )}
      otherContent={
        <>
          <EmailPreferences viewerId={user.id} />
          <AccountSection viewerId={user.id} />
        </>
      }
    />
  ) : (
    <ProfileLoading />
  )
}
