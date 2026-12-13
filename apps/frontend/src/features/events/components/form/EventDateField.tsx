import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { cs } from "react-day-picker/locale"
import { useFormContext } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import { usePragueToday } from "@/features/events/hooks/usePragueToday"
import { dateToDay, dayToDate } from "@/features/events/lib/dateRange"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"
import { formatDay } from "@/features/events/lib/formatEvent"

/** The day of the event, picked in a calendar from today on. */
export function EventDateField() {
  const { control } = useFormContext<EventFormValues>()
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const today = usePragueToday()
  return (
    <FormField
      control={control}
      name="day"
      render={({ field }) => (
        <FormItem className="order-6 md:order-none">
          <FormLabel>Datum *</FormLabel>
          <Popover
            open={isCalendarOpen}
            onOpenChange={setIsCalendarOpen}
          >
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  ref={field.ref}
                  type="button"
                  variant="outline"
                  onBlur={field.onBlur}
                  className={cn(
                    "h-11 w-full justify-between bg-card px-3 text-base font-normal md:text-sm",
                    !field.value && "text-muted-foreground",
                  )}
                >
                  {field.value ? formatDay(field.value) : "Vyber datum"}
                  <ChevronDown className="text-muted-foreground" />
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-auto"
            >
              <Calendar
                mode="single"
                locale={cs}
                weekStartsOn={1}
                showOutsideDays={false}
                defaultMonth={dayToDate(field.value || today)}
                disabled={{ before: dayToDate(today) }}
                selected={field.value ? dayToDate(field.value) : undefined}
                onSelect={(date) => {
                  field.onChange(date ? dateToDay(date) : "")
                  setIsCalendarOpen(false)
                }}
                className="p-0"
              />
            </PopoverContent>
          </Popover>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
