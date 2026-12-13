import type { ReactNode } from "react"
import { useFormContext } from "react-hook-form"

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { Catalog } from "@/lib/catalog/catalogSearch"

import { ApprovalModeField } from "@/features/events/components/EventForm/ApprovalModeField"
import { EventActivityField } from "@/features/events/components/EventForm/EventActivityField"
import { EventDateField } from "@/features/events/components/EventForm/EventDateField"
import { EventImageField } from "@/features/events/components/EventForm/EventImageField"
import { EventTimeFields } from "@/features/events/components/EventForm/EventTimeFields"
import { FormColumn } from "@/features/events/components/EventForm/FormColumn"
import { ParticipantCountFields } from "@/features/events/components/EventForm/ParticipantCountFields"
import { VisibilityField } from "@/features/events/components/EventForm/VisibilityField"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

type WhatAndWhenColumnProps = {
  categories: Catalog["categories"]
  isEdit: boolean
  /** A group's event: its activity is the group's. */
  isGroup: boolean
  /** A new group event: the admin picks who sees it. */
  isGroupCreate: boolean
  approvedCount: number
  initialOffAppCount: number
  canSetEmailOnJoin: boolean
  hasRequestEmailsOff: boolean
  isMembersOnlyLocked: boolean
  membersOnlyPlus?: ReactNode
  onPreparingImageChange: (isPreparing: boolean) => void
}

/** „Co a kdy“: what the event is, when, for how many and how to join. */
export function WhatAndWhenColumn(props: WhatAndWhenColumnProps) {
  const { control } = useFormContext<EventFormValues>()
  return (
    <FormColumn heading="Co a kdy">
      <FormField
        control={control}
        name="title"
        render={({ field }) => (
          <FormItem className="order-1 md:order-none">
            <FormLabel>Název akce *</FormLabel>
            <FormControl>
              <Input
                placeholder="např. Deskovky po práci v Karlíně"
                autoComplete="off"
                className="h-11"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <EventActivityField
        categories={props.categories}
        lockedBecause={props.isEdit ? "edit" : props.isGroup ? "group" : undefined}
      />
      <EventDateField />
      <EventTimeFields />
      <ParticipantCountFields
        isEdit={props.isEdit}
        approvedCount={props.approvedCount}
        initialOffAppCount={props.initialOffAppCount}
      />
      <FormField
        control={control}
        name="description"
        render={({ field }) => (
          <FormItem className="order-9 md:order-none">
            <FormLabel>Popis</FormLabel>
            <FormControl>
              <Textarea
                placeholder="např. Hrajeme středně těžké hry, hry půjčíme."
                className="min-h-24"
                {...field}
              />
            </FormControl>
            {/* price, level and what to bring have their own fields below */}
            <FormDescription>Napiš, co tě na akci čeká a jak bude probíhat.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <ApprovalModeField
        isEdit={props.isEdit}
        canSetEmailOnJoin={props.canSetEmailOnJoin}
        hasRequestEmailsOff={props.hasRequestEmailsOff}
      />
      {props.isGroupCreate ? (
        <VisibilityField
          isMembersOnlyLocked={props.isMembersOnlyLocked}
          membersOnlyPlus={props.membersOnlyPlus}
        />
      ) : null}
      <EventImageField onPreparingChange={props.onPreparingImageChange} />
    </FormColumn>
  )
}
