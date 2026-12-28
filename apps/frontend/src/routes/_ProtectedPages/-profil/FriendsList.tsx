import { useState, type ReactNode } from "react"
import { Search } from "lucide-react"

import { Input } from "@/components/ui/input"

import type { FriendLists } from "@/features/friends/api/friendsSchemas"
import { FriendRow, ROWS } from "@/features/friends/components/FriendRows"
import { matchesName } from "@/features/friends/lib/friends"

import { FriendsEmpty } from "./FriendsEmpty"
import { NoFriends } from "./NoFriends"

export function FriendsList({
  friends,
  emptyActions,
}: {
  friends: FriendLists["friends"]
  emptyActions?: ReactNode
}) {
  const [text, setText] = useState("")
  if (friends.length === 0) return <NoFriends actions={emptyActions} />
  const found = friends.filter((person) => matchesName(person, text))
  return (
    <div className="flex flex-col gap-4">
      <div
        role="search"
        className="relative w-full md:max-w-105"
      >
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Hledat mezi přáteli"
          placeholder="Jméno"
          maxLength={100}
          // 16 px on phones, or iOS zooms in
          className="pl-9 text-base md:text-sm"
        />
      </div>
      {found.length === 0 ? (
        <FriendsEmpty>
          Nikoho takového mezi přáteli nemáš. Přátele si přidáš na jejich profilu.
        </FriendsEmpty>
      ) : (
        <ul
          aria-label="Přátelé"
          className={ROWS}
        >
          {found.map((person) => (
            <FriendRow
              key={person.id}
              person={person}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
