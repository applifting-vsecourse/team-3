import { useEffect, useId, useMemo, useRef, useState, type Ref } from "react"
import { ImagePlus, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { IMAGE_ACCEPT, imageProblem, prepareImage, type ImageChange } from "@/lib/image"

/**
 * An event's or a group's own image in its form (#77): none (the activity's
 * photo shows), the one already uploaded (editing), or a file picked now.
 */
export type ImageFieldValue =
  { kind: "none" } | { kind: "uploaded"; src: string } | { kind: "file"; file: File }

/** The field's starting value: the image the event or group has, if any. */
export const initialImageValue = (src: string | null | undefined): ImageFieldValue =>
  src ? { kind: "uploaded", src } : { kind: "none" }

/** What to send after saving: a picked file, removing the image it had, or nothing. */
export const imageChangeOf = (value: ImageFieldValue, hasImage: boolean): ImageChange =>
  value.kind === "file"
    ? { kind: "set", file: value.file }
    : value.kind === "none" && hasImage
      ? { kind: "remove" }
      : { kind: "keep" }

/** While a picked photo is made ready (review #704). */
const PREPARING = "Připravujeme obrázek…"

type ImageFieldProps = {
  /** The visible control; FormControl gives it the label's id and the error's description. */
  ref?: Ref<HTMLButtonElement>
  value: ImageFieldValue
  onChange: (value: ImageFieldValue) => void
  /** The empty field's button, e.g. „Přidat plakát nebo fotku“ (Figma D-01). */
  addLabel: string
  /** The id of the field's visible label: each button's name is its own text, then the label's. */
  labelId: string
  /** A picked file that can't be used: the field keeps what it had and shows why. */
  onRefuse: (message: string) => void
  /**
   * A picked photo is being made ready (a big one shrunk, QA-A193): until then the form waits,
   * else it would save without it (review #704).
   */
  onPreparingChange?: (isPreparing: boolean) => void
  /** From FormControl, for the visible control. */
  id?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean
}

/**
 * Figma Pole/Plakát nebo fotka (D-01, F-20): without an image one wide dashed
 * outline button; with one its preview as the card will show it, „Vyměnit
 * obrázek“ and „Odebrat“. The file input is the kit's, hidden: the button opens it.
 *
 * Each button is named by the text it shows and then the field's label
 * („Vyměnit obrázek Plakát nebo fotka“, DESIGN.md › Accessibility, WCAG 2.5.3):
 * the label alone would hide what the button does. After a pick, a refusal or
 * „Odebrat“ the field's button keeps the focus, though the other one replaces it.
 */
export function ImageField({
  ref,
  value,
  onChange,
  onRefuse,
  onPreparingChange,
  addLabel,
  labelId,
  ...control
}: ImageFieldProps) {
  const textId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const pickRef = useRef<HTMLButtonElement | null>(null)
  const [isPreparing, setIsPreparing] = useState(false)
  const file = value.kind === "file" ? value.file : null
  const fileUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(
    () => () => {
      if (fileUrl) URL.revokeObjectURL(fileUrl)
    },
    [fileUrl],
  )
  const previewSrc = value.kind === "uploaded" ? value.src : fileUrl

  const setPickRef = (node: HTMLButtonElement | null) => {
    pickRef.current = node
    if (typeof ref === "function") ref(node)
    else if (ref) ref.current = node
  }
  // the button pressed may be gone after the change: focus the one in its place
  const refocus = () => requestAnimationFrame(() => pickRef.current?.focus())
  const named = (id: string) => ({ "aria-labelledby": `${id} ${labelId}` })

  const fileInput = (
    <Input
      ref={fileRef}
      type="file"
      accept={IMAGE_ACCEPT}
      // the button is the control and opens it; `hidden`, not `sr-only`: the kit's `w-full`
      // beat its 1 px and the page scrolled sideways by the field's offset
      className="hidden"
      onChange={async (event) => {
        const chosen = event.target.files?.[0]
        // the same file again must fire a change next time too
        event.target.value = ""
        if (!chosen) return
        // a big phone photo is shrunk here, not refused (QA-A193); a 50 Mpx one takes seconds on
        // a phone, so the field says so meanwhile and the form waits (review #704)
        setIsPreparing(true)
        onPreparingChange?.(true)
        try {
          const picked = await prepareImage(chosen)
          const problem = imageProblem(picked)
          if (problem) onRefuse(problem)
          else onChange({ kind: "file", file: picked })
        } finally {
          setIsPreparing(false)
          onPreparingChange?.(false)
        }
        refocus()
      }}
    />
  )

  if (!previewSrc) {
    return (
      <>
        <Button
          ref={setPickRef}
          type="button"
          variant="outline"
          className="h-22 w-full flex-col gap-1 border-dashed bg-card font-normal"
          disabled={isPreparing}
          onClick={() => fileRef.current?.click()}
          {...control}
          {...named(`${textId}-pick`)}
        >
          {isPreparing ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : (
            <ImagePlus className="size-5 text-muted-foreground" />
          )}
          <span id={`${textId}-pick`}>{isPreparing ? PREPARING : addLabel}</span>
        </Button>
        {fileInput}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <img
        src={previewSrc}
        // decoration: the label says what it is
        alt=""
        className="h-40 w-full rounded-xl border border-card-border object-cover contrast-110 saturate-86 md:h-50"
      />
      <div className="flex gap-2">
        <Button
          ref={setPickRef}
          type="button"
          variant="outline"
          disabled={isPreparing}
          onClick={() => fileRef.current?.click()}
          {...control}
          {...named(`${textId}-replace`)}
        >
          {isPreparing ? <Loader2 className="size-4 animate-spin" /> : null}
          <span id={`${textId}-replace`}>{isPreparing ? PREPARING : "Vyměnit obrázek"}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            onChange({ kind: "none" })
            refocus()
          }}
          {...named(`${textId}-remove`)}
        >
          <span id={`${textId}-remove`}>Odebrat</span>
        </Button>
      </div>
      {fileInput}
    </div>
  )
}
