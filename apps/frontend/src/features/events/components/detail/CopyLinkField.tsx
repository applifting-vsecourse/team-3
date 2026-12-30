import { useId } from "react"
import { Copy } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { copyLink } from "@/features/events/lib/shareActions"

/** Desktop: the link to see and select, and the button that copies it — the dialog's primary. */
export function CopyLinkField({ url }: { url: string }) {
  const id = useId()
  return (
    <div className="flex items-end gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Label htmlFor={id}>Odkaz na akci</Label>
        <Input
          id={id}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
      </div>
      <Button onClick={() => void copyLink(url)}>
        <Copy />
        Kopírovat odkaz
      </Button>
    </div>
  )
}
