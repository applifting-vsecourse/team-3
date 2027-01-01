import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { toast } from "sonner"

import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"

import { useDecideRequest, useRemoveMember } from "./useGroupMutations"

export type RequestDecision = "approve" | "reject" | "block"

const RESULT: Record<RequestDecision, string> = {
  approve: "Schváleno",
  reject: "Zamítnuto",
  block: "Zablokováno",
}

export type RequestQueue = ReturnType<typeof useRequestQueue>

/**
 * The group's requests one after another: who is on top, the decision and where the focus goes
 * next. It lives above the list, which leaves the page with its last request.
 */
export function useRequestQueue(
  groupId: string,
  requests: GroupMemberEntry[],
  /** Where the focus goes once nobody waits. */
  afterLastRef: RefObject<HTMLElement | null>,
) {
  const decideRequest = useDecideRequest(groupId)
  const removeMember = useRemoveMember(groupId)
  const [pickedId, setPickedId] = useState<string | null>(null)
  // what a screen reader hears with the next name: the focus moving there cuts the toast off
  const [lastResult, setLastResult] = useState<{ userId: string; text: string } | null>(null)
  // one mutation keeps only its last call's variables, so each request keeps its own (review #318)
  const [deciding, setDeciding] = useState<ReadonlySet<string>>(new Set())
  const [isApprovingAll, setIsApprovingAll] = useState(false)
  const current = requests.find((request) => request.userId === pickedId) ?? requests.at(0)
  const currentId = current?.userId

  const currentHeadingRef = useRef<HTMLHeadingElement>(null)
  const focusNext = useCallback(() => {
    ;(currentHeadingRef.current ?? afterLastRef.current)?.focus()
  }, [afterLastRef])
  /** For a window whose button left with the request: read when it closes. */
  const nextFocusRef = useMemo(
    () => ({
      get current() {
        return currentHeadingRef.current ?? afterLastRef.current
      },
    }),
    [afterLastRef],
  )
  const shouldFocusNext = useRef(false)
  const isFocusInside = useRef(false)
  useEffect(() => {
    // another admin decided the request on top: its card left with the focus
    const isFocusLost = isFocusInside.current && document.activeElement === document.body
    if (!shouldFocusNext.current && !isFocusLost) return
    shouldFocusNext.current = false
    isFocusInside.current = false
    focusNext()
  }, [currentId, focusNext])

  const send = (request: GroupMemberEntry, decision: RequestDecision) =>
    decision === "block"
      ? removeMember.mutateAsync({ userId: request.userId, action: "block" })
      : decideRequest.mutateAsync({ userId: request.userId, decision })

  /** Rejects when it didn't go through; the toast has said why. */
  const decide = async (request: GroupMemberEntry, decision: RequestDecision) => {
    setDeciding((ids) => new Set(ids).add(request.userId))
    const text = `${RESULT[decision]}: ${personLabel(request)}`
    // known before the list reloads and the focus moves: the answer waits for more than the list
    setLastResult({ userId: request.userId, text })
    try {
      await send(request, decision)
      toast.success(text)
    } catch (error) {
      setLastResult((last) => (last?.userId === request.userId ? null : last))
      toast.error((error as Error).message)
      throw error
    } finally {
      setDeciding((ids) => {
        const next = new Set(ids)
        next.delete(request.userId)
        return next
      })
    }
  }

  return {
    requests,
    current,
    others: requests.filter((request) => request !== current),
    // while the request is still on top, nothing has happened to it yet
    lastResult: lastResult && lastResult.userId !== currentId ? lastResult.text : null,
    /** For what holds the requests, to notice the focus leaving the page with one of them. */
    focusWatch: {
      onFocus: () => {
        isFocusInside.current = true
      },
      onBlur: () => {
        isFocusInside.current = false
      },
    },
    currentHeadingRef,
    nextFocusRef,
    isApprovingAll,
    isAnyDeciding: isApprovingAll || deciding.size > 0,
    isDeciding: (request: GroupMemberEntry) => isApprovingAll || deciding.has(request.userId),
    pick: (request: GroupMemberEntry) => {
      shouldFocusNext.current = true
      setLastResult(null)
      setPickedId(request.userId)
    },
    decide,
    approve: async (request: GroupMemberEntry) => {
      shouldFocusNext.current = true
      try {
        await decide(request, "approve")
      } catch {
        // the request stays and so does its card; the pressed button lost the focus meanwhile
        shouldFocusNext.current = false
        focusNext()
      }
    },
    approveAll: async () => {
      setIsApprovingAll(true)
      let approved = 0
      // the first refusal's reason, as one „Schválit“ says it: decided meanwhile, but also no
      // connection, the group deactivated or no admin any more (review #704)
      let reason: string | undefined
      for (const request of requests) {
        try {
          await decideRequest.mutateAsync({ userId: request.userId, decision: "approve" })
          approved++
        } catch (error) {
          // the list reloads and shows what is left
          reason ??= (error as Error).message
        }
      }
      setIsApprovingAll(false)
      if (approved === requests.length) toast.success(`Schváleno žádostí: ${approved}`)
      else toast.error(`Schváleno ${approved} z ${requests.length}. ${reason}`)
    },
  }
}
