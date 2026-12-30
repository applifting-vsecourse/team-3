import { useEffect, useId, useRef, useState } from "react"
import { Camera, Loader2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { IMAGE_ACCEPT, imageProblem, prepareImage } from "@/lib/image"

import type { PhotoChange } from "@/features/profile/api/profileUpload"

import { ProfileAvatar } from "./ProfileAvatar"

export function ProfilePhotoField({
  name,
  photoKey,
  value,
  isDisabled,
  error,
  onChange,
  onPreparingChange,
  onProblemChange,
}: {
  name: string
  photoKey?: string | null
  value?: PhotoChange
  isDisabled?: boolean
  error?: string
  onChange: (value: PhotoChange | undefined) => void
  /** A picked photo is being made ready (shrunk, QA-A193): saving waits for it (review #704). */
  onPreparingChange?: (isPreparing: boolean) => void
  /** Why the picked file can't be used, so the form can bring it into view. */
  onProblemChange?: (problem: string | undefined) => void
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [invalid, setInvalidMessage] = useState<string>()
  const [isPreparing, setIsPreparing] = useState(false)
  const [preview, setPreview] = useState<{ file: File; url: string }>()
  const file = value?.type === "replace" ? value.file : undefined
  const message = invalid ?? error
  const setInvalid = (problem: string | undefined) => {
    setInvalidMessage(problem)
    onProblemChange?.(problem)
  }

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    let isCurrent = true
    queueMicrotask(() => {
      if (isCurrent) setPreview({ file, url })
    })
    return () => {
      isCurrent = false
      URL.revokeObjectURL(url)
    }
  }, [file])

  return (
    <fieldset
      disabled={isDisabled}
      className="min-w-0 rounded-2xl border border-card-border bg-card px-4 py-3"
    >
      <legend className="px-1 text-sm font-semibold">Profilová fotka</legend>
      <div className="flex flex-wrap items-center gap-4">
        <ProfileAvatar
          name={name}
          photoKey={value?.type === "remove" ? null : photoKey}
          preview={file && preview?.file === file ? preview.url : undefined}
          className="size-16"
        />
        <div className="min-w-0 flex-1 basis-40 space-y-2">
          <input
            ref={input}
            type="file"
            id={`${id}-file`}
            aria-label="Soubor profilové fotky"
            accept={IMAGE_ACCEPT}
            className="hidden"
            onChange={async (event) => {
              const chosen = event.currentTarget.files?.[0]
              event.currentTarget.value = ""
              if (!chosen) return
              // a big phone photo is shrunk here, not refused (QA-A193); that takes seconds on a
              // phone, so the button says so meanwhile and saving waits (review #704)
              setIsPreparing(true)
              onPreparingChange?.(true)
              try {
                const selected = await prepareImage(chosen)
                const problem =
                  selected.size === 0 ? "Soubor s fotkou je prázdný." : imageProblem(selected)
                setInvalid(problem ?? undefined)
                if (!problem) onChange({ type: "replace", file: selected })
              } finally {
                setIsPreparing(false)
                onPreparingChange?.(false)
              }
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              aria-describedby={`${id}-hint${message ? ` ${id}-error` : ""}`}
              className="min-h-11"
              disabled={isPreparing}
              onClick={() => input.current?.click()}
            >
              {isPreparing ? (
                <Loader2
                  aria-hidden
                  className="animate-spin"
                />
              ) : (
                <Camera aria-hidden />
              )}{" "}
              {isPreparing
                ? "Připravujeme fotku…"
                : photoKey || file
                  ? "Vyměnit fotku"
                  : "Nahrát fotku"}
            </Button>
            {value ? (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                onClick={() => {
                  setInvalid(undefined)
                  onChange(undefined)
                }}
              >
                Vrátit fotku
              </Button>
            ) : photoKey ? (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                onClick={() => {
                  setInvalid(undefined)
                  onChange({ type: "remove" })
                }}
              >
                <X aria-hidden /> Odebrat fotku
              </Button>
            ) : null}
          </div>
          {file ? <p className="text-sm break-all">{file.name}</p> : null}
          <p
            id={`${id}-hint`}
            className="text-xs text-muted-foreground"
          >
            JPEG, PNG nebo WebP, velkou fotku zmenšíme. Kdo fotku uvidí, nastavíš níž.
          </p>
        </div>
      </div>
      {message ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-2 text-sm text-destructive"
        >
          {message}
        </p>
      ) : null}
    </fieldset>
  )
}
