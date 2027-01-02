import { useState, type ReactNode } from "react"
import { act, cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { anEventDetail } from "@/features/events/test/anEvent"

import { ParticipationAction } from "./ParticipationAction"
import type { Viewer } from "./participationActionProps"

/** „Jdu · … ▾“ › „Odhlásit se z akce“ (N40): opens the confirmation. */
const openLeave = async () => {
  await userEvent.click(screen.getByRole("button", { name: /^Jdu/ }))
  await userEvent.click(screen.getByRole("menuitem", { name: "Odhlásit se z akce" }))
}

// the fixture starts Fri 23. 10. 2026 17:30 Prague time
const before = new Date("2026-10-23T08:00:00.000Z")
// the fixture starts at 15:30 UTC; an end after 16:00, when the tests say it has started
const afterNow = new Date("2026-10-23T18:00:00.000Z")
const jakub: Viewer = { id: "u9" }
const organizer: Viewer = { id: "u1" } // the fixture's organizer

type RenderOptions = {
  viewer?: Viewer | null
  /** Undefined for „still loading“; left out, not rated (null). */
  myEventStars?: number | null
  isPending?: boolean
  now?: Date
  outsideGroup?: ReactNode
  /** The organizer's next step, as the page builds it (#557). */
  organizerAction?: ReactNode
}

/** Stands in for the page's OrganizerAction (#557). */
const nextStep = <button type="button">Sdílet odkaz</button>

const renderAction = async (event: Partial<EventDetail> = {}, options: RenderOptions = {}) => {
  // a missing viewer is Jakub; an explicit null is a visitor
  const { viewer = jakub, isPending = false, now = before, outsideGroup, organizerAction } = options
  const myEventStars = "myEventStars" in options ? options.myEventStars : null
  const onJoin = vi.fn().mockResolvedValue(anEventDetail({ ...event, myParticipation: "approved" }))
  const onLeave = vi.fn().mockResolvedValue(undefined)
  await renderWithRouter(
    <ParticipationAction
      event={anEventDetail(event)}
      viewer={viewer}
      signInFrom="/akce/e1"
      isPending={isPending}
      onJoin={onJoin}
      onLeave={onLeave}
      outsideGroup={outsideGroup}
      organizerAction={organizerAction}
      myEventStars={myEventStars}
      now={now}
    />,
  )
  return { onJoin, onLeave }
}

/** A request the test answers when it wants to. */
const aRequest = () => {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((resolveRequest, rejectRequest) => {
    resolve = resolveRequest
    reject = rejectRequest
  })
  return { promise, resolve, reject }
}

/** The page around the action: pending while the request is out, then the detail as the API answers. */
function Page({
  event,
  request,
  answer,
  numbersAfter = {},
  isCacheFirst = false,
}: {
  event: Partial<EventDetail>
  request: () => Promise<void>
  answer: EventDetail["myParticipation"]
  /** The occupancy the API answers with, e.g. the minimum reached by this place. */
  numbersAfter?: Partial<EventDetail>
  /**
   * As React Query does it: the cache (the page's detail) changes in `onSuccess`, before
   * `mutateAsync` resolves — the action must not wait for the promise to know what happened.
   */
  isCacheFirst?: boolean
}) {
  const [detail, setDetail] = useState(() => anEventDetail(event))
  const [isPending, setIsPending] = useState(false)
  const send = async () => {
    setIsPending(true)
    try {
      await request()
      const updated = { ...detail, ...numbersAfter, myParticipation: answer }
      setDetail(updated)
      if (isCacheFirst) await new Promise((resolve) => setTimeout(resolve, 50))
      return updated
    } finally {
      setIsPending(false)
    }
  }
  return (
    <ParticipationAction
      event={detail}
      viewer={jakub}
      signInFrom="/akce/e1"
      isPending={isPending}
      myEventStars={null}
      onJoin={send}
      onLeave={send}
      now={before}
    />
  )
}

describe("ParticipationAction", () => {
  it("an event without approval: „Přijdu“ joins", async () => {
    const { onJoin } = await renderAction()

    await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))
    expect(onJoin).toHaveBeenCalledOnce()
  })

  it("joined before: „Jdu · koná se ▾“, whose menu leaves after asking (N40)", async () => {
    const { onLeave } = await renderAction({ myParticipation: "approved" })

    // PO 26. 11.: „Máš místo“ is a flash at joining, not a block hanging at the event
    expect(screen.queryByText("Máš místo. Parta je o jednoho větší.")).not.toBeInTheDocument()
    // one button, no second „Odhlásit se“ beside the state
    expect(screen.getByRole("button", { name: "Jdu · koná se" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
    expect(screen.queryByRole("button", { name: "Odhlásit se" })).not.toBeInTheDocument()
    // opening the page doesn't move the focus, only a change does
    expect(document.body).toHaveFocus()
    await openLeave()
    const dialog = screen.getByRole("dialog", { name: "Odhlásit se z akce?" })
    expect(onLeave).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole("button", { name: "Odhlásit se" }))
    expect(onLeave).toHaveBeenCalledOnce()
  })

  it("the menu says where you are: „Jdeš na akci“", async () => {
    await renderAction({ myParticipation: "approved" })

    await userEvent.click(screen.getByRole("button", { name: "Jdu · koná se" }))
    expect(screen.getByRole("menu")).toHaveTextContent("Jdeš na akci")
  })

  it("„Zpět“ in the dialog keeps the place", async () => {
    const { onLeave } = await renderAction({ myParticipation: "approved" })

    await openLeave()
    await userEvent.click(screen.getByRole("button", { name: "Zpět" }))
    expect(onLeave).not.toHaveBeenCalled()
  })

  it("a full event: „Plno“, inactive and muted (outline, not lime)", async () => {
    await renderAction({ isFull: true, freeSpots: 0, approvedCount: 12 })

    expect(screen.getByRole("button", { name: "Plno" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Plno" })).toHaveAttribute("data-variant", "outline")
    expect(screen.queryByRole("button", { name: "Přijdu" })).not.toBeInTheDocument()
  })

  it("the organizer: the next step is the primary action, „Jdu taky“ outline beside it (#557, N39)", async () => {
    await renderAction({ canManage: true }, { viewer: organizer, organizerAction: nextStep })

    expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Jdu taky" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
    // the management is part of the detail now (PO 29. 11.): no click to another page
    expect(screen.queryByRole("link", { name: "Spravovat akci" })).toBeNull()
  })

  it("the organizer without a next step: „Přijdu“ is the primary action itself (#557)", async () => {
    await renderAction({ canManage: true }, { viewer: organizer })

    expect(screen.getByRole("button", { name: "Přijdu" })).toHaveAttribute(
      "data-variant",
      "default",
    )
    expect(screen.queryByRole("link", { name: "Spravovat akci" })).toBeNull()
  })

  // #281 (review #278): not only in the toast after „Zveřejnit“
  it("the organizer finds the way to Moje akce › Pořádám on the event, not only in the toast", async () => {
    await renderAction({ canManage: true }, { viewer: organizer })

    expect(screen.getByRole("link", { name: "Moje akce › Pořádám" })).toHaveAttribute(
      "href",
      "/moje/akce?tab=poradam",
    )
  })

  it("someone else's event has no such link", async () => {
    await renderAction({}, { viewer: { id: "u9" } })

    expect(screen.queryByRole("link", { name: "Moje akce › Pořádám" })).toBeNull()
  })

  it("the organizer sees the next step and next to it „Jdu taky“, even with approval", async () => {
    const { onJoin } = await renderAction(
      { approvalMode: "approval", canManage: true },
      { viewer: organizer, organizerAction: nextStep },
    )

    expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Jdu taky" }))
    expect(onJoin).toHaveBeenCalledOnce()
  })

  it("a visitor sees „Plno“ on a full event, not a sign-in for a place there isn't", async () => {
    await renderAction({ isFull: true, freeSpots: 0, approvedCount: 12 }, { viewer: null })

    expect(screen.getByRole("button", { name: "Plno" })).toBeDisabled()
    expect(screen.queryByRole("link", { name: "Přihlásit se na akci" })).not.toBeInTheDocument()
    // who already has a place or a request still gets back to the event
    expect(screen.getByRole("link", { name: "Přihlas se k účtu" })).toHaveAttribute(
      "href",
      "/login?from=%2Fakce%2Fe1",
    )
  })

  it("a cancelled event still wins over „Plno“ for a visitor", async () => {
    const full = { isFull: true, freeSpots: 0, approvedCount: 12 }
    await renderAction({ ...full, status: "cancelled" }, { viewer: null })
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("…and once it has started, a visitor is told so", async () => {
    await renderAction(
      { isFull: true, freeSpots: 0, approvedCount: 12, endsAt: afterNow },
      { viewer: null, now: new Date("2026-10-23T16:00:00.000Z") },
    )
    expect(screen.getByText("Akce už začala.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Plno" })).not.toBeInTheDocument()
  })

  it("a visitor is offered the sign-in that comes back to the event", async () => {
    await renderAction({}, { viewer: null })

    const link = screen.getByRole("link", { name: "Přihlásit se na akci" })
    expect(link).toHaveAttribute("href", "/login?from=%2Fakce%2Fe1")
  })

  it("with approval a visitor is offered the request, not a place (QA-A007)", async () => {
    await renderAction({ approvalMode: "approval" }, { viewer: null })

    const link = screen.getByRole("link", { name: "Poslat žádost o účast" })
    expect(link).toHaveAttribute("href", "/login?from=%2Fakce%2Fe1")
    expect(
      screen.getByText("Organizátor schvaluje účast. Po přihlášení tě vrátíme sem."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Přihlásit se na akci" })).not.toBeInTheDocument()
  })

  it("with approval, „Poslat žádost“ asks first and then sends the request (A-05a, #53)", async () => {
    const { onJoin } = await renderAction({ approvalMode: "approval" })

    expect(screen.queryByRole("button", { name: "Přijdu" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Poslat žádost" }))
    const dialog = screen.getByRole("dialog", { name: "Poslat žádost o účast?" })
    expect(onJoin).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))
    // no message written: none is sent
    await waitFor(() => expect(onJoin).toHaveBeenCalledExactlyOnceWith(null))
  })

  it("the request dialog says which event and sends the message, trimmed (A-05a, #175)", async () => {
    const { onJoin } = await renderAction({ approvalMode: "approval" })

    await userEvent.click(screen.getByRole("button", { name: "Poslat žádost" }))
    const dialog = screen.getByRole("dialog", { name: "Poslat žádost o účast?" })
    expect(dialog).toHaveTextContent(
      "Language exchange: CZ/EN/ES, pá 23. 10. v 17:30. Organizátor žádost schválí nebo zamítne; do začátku akce ji můžeš stáhnout.",
    )
    const message = within(dialog).getByRole("textbox", {
      name: "Zpráva pro organizátora (nepovinné)",
    })
    expect(message).toHaveAccessibleDescription(
      "Max. 500 znaků. Napiš třeba, co hraješ a proč se hlásíš.",
    )
    await userEvent.type(message, "  Brass jsem hrál dvakrát.  ")
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))

    await waitFor(() => expect(onJoin).toHaveBeenCalledExactlyOnceWith("Brass jsem hrál dvakrát."))
  })

  it("a message over 500 characters is not sent; the field says why (#175)", async () => {
    const { onJoin } = await renderAction({ approvalMode: "approval" })

    await userEvent.click(screen.getByRole("button", { name: "Poslat žádost" }))
    const dialog = screen.getByRole("dialog", { name: "Poslat žádost o účast?" })
    const message = within(dialog).getByRole("textbox")
    await userEvent.click(message)
    await userEvent.paste("x".repeat(501))
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))

    expect(await within(dialog).findByText("Zpráva může mít nejvýš 500 znaků")).toBeInTheDocument()
    expect(message).toHaveAttribute("aria-invalid", "true")
    expect(onJoin).not.toHaveBeenCalled()

    // exactly 500 goes
    await userEvent.clear(message)
    await userEvent.click(message)
    await userEvent.paste("x".repeat(500))
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))
    await waitFor(() => expect(onJoin).toHaveBeenCalledExactlyOnceWith("x".repeat(500)))
  })

  it("a request can be called off before it's sent", async () => {
    const { onJoin } = await renderAction({ approvalMode: "approval" })

    await userEvent.click(screen.getByRole("button", { name: "Poslat žádost" }))
    await userEvent.click(screen.getByRole("button", { name: "Zpět" }))

    expect(onJoin).not.toHaveBeenCalled()
  })

  it("a full event with approval takes no request: „Plno“", async () => {
    await renderAction({ approvalMode: "approval", isFull: true, freeSpots: 0, approvedCount: 12 })

    expect(screen.getByRole("button", { name: "Plno" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Poslat žádost" })).not.toBeInTheDocument()
  })

  it("a rejected request is told so and can't be sent again", async () => {
    await renderAction({ approvalMode: "approval", myParticipation: "rejected" })

    expect(screen.getByText("Tentokrát to nevyšlo")).toBeInTheDocument()
    expect(
      screen.getByText("Tvoje žádost o účast nebyla přijata. Mrkni na podobné akce v okolí."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Poslat žádost" })).not.toBeInTheDocument()
    // not a dead end (UX audit U2): the same activity in the same locality
    expect(screen.getByRole("link", { name: "Podobné akce v okolí" })).toHaveAttribute(
      "href",
      "/akce?lokalita=praha-8&aktivita=jazykovy-tandem",
    )
  })

  it("a waiting request says where the decision shows, and can be withdrawn", async () => {
    await renderAction({ approvalMode: "approval", myParticipation: "pending" })

    expect(screen.getByText("Žádost čeká na schválení")).toBeInTheDocument()
    expect(screen.getByText("Rozhodnutí uvidíš tady a v Mých akcích.")).toBeInTheDocument()
    // Figma A-05 · Stavy: withdrawing is outline, under the state
    expect(screen.getByRole("button", { name: "Stáhnout žádost" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
  })

  it("after the start there is nothing to join or leave; a participant still sees they're in", async () => {
    await renderAction(
      { myParticipation: "approved", endsAt: afterNow },
      { now: new Date("2026-10-23T16:00:00.000Z") },
    )

    // PO 26. 11.: while it is on, when and where the rating comes
    expect(
      screen.getByText(
        /^Akce právě probíhá a máš na ní místo\. Ohodnotit ji půjde tady na detailu po skončení, od /,
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  // PO 26. 11.: the organizer rates the participants from the detail, as participants rate here
  it("once over, the organizer gets „Ohodnotit účastníky“ on the detail", async () => {
    await renderAction(
      { approvedCount: 8, missingToMin: 0, endsAt: afterNow, canManage: true },
      { viewer: organizer, now: new Date("2026-10-24T08:00:00.000Z") },
    )

    expect(screen.getByRole("link", { name: "Ohodnotit účastníky" })).toHaveAttribute(
      "href",
      expect.stringContaining("/hodnoceni-ucastniku"),
    )
    expect(screen.queryByRole("link", { name: "Spravovat akci" })).toBeNull()
  })

  it("once over, it says when it was; how many came is in the panel above (Figma A-05h, #61)", async () => {
    await renderAction(
      { approvedCount: 8, missingToMin: 0, endsAt: afterNow },
      { viewer: null, now: new Date("2026-10-24T08:00:00.000Z") },
    )

    expect(screen.getByText("Akce proběhla v pátek 23. 10.")).toBeInTheDocument()
    expect(screen.queryByText(/Sešlo se/)).not.toBeInTheDocument()
    // a way on, not just a sentence about it (review #269)
    expect(screen.getByRole("link", { name: "Podobné akce najdeš v Akcích" })).toHaveAttribute(
      "href",
      "/akce?lokalita=praha-8&aktivita=jazykovy-tandem",
    )
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("over, who went to it sees „Příště“ with the next date before the similar events (#548)", async () => {
    await renderAction(
      {
        approvedCount: 8,
        missingToMin: 0,
        endsAt: afterNow,
        myParticipation: "approved",
        // Sat 7. 11., 18:00 in Prague
        nextEvent: {
          id: "e9",
          title: "Tandem v Karlíně",
          startsAt: new Date("2026-11-07T17:00:00.000Z"),
        },
      },
      { now: new Date("2026-10-24T08:00:00.000Z") },
    )

    expect(screen.getByText("Příště:").closest("p")).toHaveTextContent(
      "Příště: So 7. 11. · 18:00 · Tandem v Karlíně",
    )
    const links = screen.getAllByRole("link").map((link) => link.textContent)
    expect(links.indexOf("Tandem v Karlíně")).toBeLessThan(
      links.indexOf("Podobné akce najdeš v Akcích"),
    )
    expect(screen.getByRole("link", { name: "Tandem v Karlíně" })).toHaveAttribute(
      "href",
      "/akce/e9",
    )
  })

  it("over, nothing about the next date when the API has none (#548)", async () => {
    await renderAction(
      {
        approvedCount: 8,
        missingToMin: 0,
        endsAt: afterNow,
        myParticipation: "approved",
        nextEvent: null,
      },
      { now: new Date("2026-10-24T08:00:00.000Z") },
    )

    expect(screen.queryByText("Příště:")).not.toBeInTheDocument()
  })

  it("over, who had a place gets „Ohodnotit akci“ to the rating page (Figma C-03, #66)", async () => {
    await renderAction(
      { approvedCount: 8, missingToMin: 0, endsAt: afterNow, myParticipation: "approved" },
      { now: new Date("2026-10-24T08:00:00.000Z") },
    )

    expect(screen.getByRole("link", { name: "Ohodnotit akci" })).toHaveAttribute(
      "href",
      "/akce/e1/hodnoceni",
    )
  })

  it("over and already rated: the stars given and the way to change them, as a secondary button (#528)", async () => {
    await renderAction(
      { approvedCount: 8, missingToMin: 0, endsAt: afterNow, myParticipation: "approved" },
      { now: new Date("2026-10-24T08:00:00.000Z"), myEventStars: 5 },
    )

    // the star read as words (QA-A142)
    const link = screen.getByRole("link", { name: "Tvoje hodnocení 5 z 5 hvězd · Upravit" })
    expect(link).toHaveAttribute("href", "/akce/e1/hodnoceni")
    expect(link).toHaveAttribute("data-variant", "outline")
    expect(screen.queryByRole("link", { name: "Ohodnotit akci" })).not.toBeInTheDocument()
  })

  it("over, while the viewer's rating loads: no rating link yet, so a rated event doesn't flash „Ohodnotit akci“ (#528)", async () => {
    await renderAction(
      { approvedCount: 8, missingToMin: 0, endsAt: afterNow, myParticipation: "approved" },
      { now: new Date("2026-10-24T08:00:00.000Z"), myEventStars: undefined },
    )

    expect(
      screen.queryByRole("link", { name: /Ohodnotit akci|Tvoje hodnocení/ }),
    ).not.toBeInTheDocument()
  })

  it("over and not rated yet, „Ohodnotit akci“ is the primary button", async () => {
    await renderAction(
      { approvedCount: 8, missingToMin: 0, endsAt: afterNow, myParticipation: "approved" },
      { now: new Date("2026-10-24T08:00:00.000Z"), myEventStars: null },
    )

    expect(screen.getByRole("link", { name: "Ohodnotit akci" })).toHaveAttribute(
      "data-variant",
      "default",
    )
  })

  it.each([
    ["a visitor", {}, null],
    ["someone without a place", { myParticipation: null }, jakub],
    ["a rejected applicant", { myParticipation: "rejected" as const }, jakub],
    ["the organizer, even with a place (Q12)", { myParticipation: "approved" as const }, organizer],
  ])("over, %s gets no „Ohodnotit akci“", async (_who, participation, viewer) => {
    await renderAction(
      { approvedCount: 8, missingToMin: 0, endsAt: afterNow, ...participation },
      { viewer, now: new Date("2026-10-24T08:00:00.000Z") },
    )

    expect(screen.queryByRole("link", { name: "Ohodnotit akci" })).not.toBeInTheDocument()
  })

  it("„Ohodnotit akci“ only within the window, as the API counts it (review #315)", async () => {
    // ended Fri 23. 10. 20:00 in Prague: rating until Fri 6. 11., 23:59:59.999 (winter time)
    const event = {
      approvedCount: 8,
      missingToMin: 0,
      endsAt: afterNow,
      myParticipation: "approved" as const,
    }
    await renderAction(event, { now: new Date("2026-11-06T22:59:59.999Z") })
    expect(screen.getByRole("link", { name: "Ohodnotit akci" })).toBeInTheDocument()
    cleanup()

    await renderAction(event, { now: new Date("2026-11-06T23:00:00.000Z") })
    expect(screen.queryByRole("link", { name: "Ohodnotit akci" })).not.toBeInTheDocument()
    // the past event still says how it went
    expect(screen.getByText("Akce proběhla v pátek 23. 10.")).toBeInTheDocument()
  })

  it("over without its minimum, a participant has nothing to rate: it didn't take place", async () => {
    await renderAction(
      { approvedCount: 3, missingToMin: 1, endsAt: afterNow, myParticipation: "approved" },
      { now: new Date("2026-10-24T08:00:00.000Z") },
    )

    expect(screen.queryByRole("link", { name: "Ohodnotit akci" })).not.toBeInTheDocument()
  })

  it.each([
    [{ approvedCount: 0, missingToMin: 4 }, "Nikdo se nepřihlásil"],
    [{ approvedCount: 3, missingToMin: 1 }, "Do minima chyběl 1 člověk"],
  ])(
    "over without its minimum %o: it didn't take place, why is in the panel above, not again (#61)",
    async (numbers, line) => {
      await renderAction(
        { ...numbers, endsAt: afterNow },
        { viewer: null, now: new Date("2026-10-24T08:00:00.000Z") },
      )

      expect(screen.getByText("Akce se v pátek 23. 10. nekonala")).toBeInTheDocument()
      expect(document.querySelector<HTMLElement>("[data-slot=alert]")!).not.toHaveTextContent(line)
      expect(document.querySelector<HTMLElement>("[data-slot=alert]")!).not.toHaveTextContent(
        /Sešl/,
      )
    },
  )

  it("without an end time, at 18:05 it has started, not finished (review #269)", async () => {
    await renderAction(
      { myParticipation: "approved", endsAt: null },
      { now: new Date("2026-10-23T16:05:00.000Z") },
    )

    expect(
      screen.getByText(
        "Akce právě probíhá a máš na ní místo. Ohodnotit ji půjde tady na detailu po skončení dne akce.",
      ),
    ).toBeInTheDocument()
  })

  it("leaving in progress: it can't be sent twice", async () => {
    await renderAction({ myParticipation: "approved" }, { isPending: true })

    expect(screen.getByRole("button", { name: "Jdu · koná se" })).toBeDisabled()
  })

  it("a removed participant is told the place is gone, not that a request was rejected", async () => {
    await renderAction({ myParticipation: "removed" })

    expect(screen.getByText("Na akci už nemáš místo.")).toBeInTheDocument()
  })

  it("a cancelled event shows no action (its label is #52)", async () => {
    await renderAction({ status: "cancelled" })

    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  describe("the superadmin on a members-only event (#308, review #380)", () => {
    const membersOnly = {
      visibility: "members" as const,
      group: { id: "g1", name: "Deskovkáři" },
      canEdit: true,
      canModerate: true,
    }

    it("outside the group: the way into the group, not „Přijdu“", async () => {
      await renderAction(membersOnly, {
        outsideGroup: <button type="button">Přidat se ke skupině</button>,
      })

      expect(screen.getByRole("button", { name: "Přidat se ke skupině" })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /Přijdu/ })).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /Požádat o místo/ })).not.toBeInTheDocument()
    })

    it("while the group loads: nothing, so „Přijdu“ never flashes", async () => {
      await renderAction(membersOnly, { outsideGroup: null })

      expect(screen.queryByRole("button")).not.toBeInTheDocument()
      expect(screen.queryByRole("link")).not.toBeInTheDocument()
    })

    it("a member of the group joins as before", async () => {
      await renderAction(membersOnly)

      expect(screen.getByRole("button", { name: /Přijdu/ })).toBeInTheDocument()
    })
  })

  it("a deactivated event, as the superadmin sees it, offers no joining (#308)", async () => {
    await renderAction({ status: "hidden", canEdit: true, canModerate: true })

    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  // review #538: Moje never lists one (GET /api/me/events, myEventSchema), and the detail neither
  it("a deactivated event never says „Jdu · koná se“, even to who had a place", async () => {
    await renderAction({ status: "hidden", myParticipation: "approved", missingToMin: 0 })

    expect(screen.queryByText(/Jdu/)).not.toBeInTheDocument()
  })

  it("a cancelled event has nothing to do in the action, its lists are in the detail (#557)", async () => {
    await renderAction({ status: "cancelled", canManage: true }, { viewer: organizer })

    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("once it has started, the action is the note, no link away (#557)", async () => {
    await renderAction(
      { canManage: true, endsAt: afterNow },
      { viewer: organizer, now: new Date("2026-10-23T16:00:00.000Z") },
    )

    expect(screen.queryByRole("link", { name: "Spravovat akci" })).toBeNull()
    expect(
      screen.getByText(
        /^Akce právě probíhá\. Účastníky ohodnotíš tady na detailu po skončení, od /,
      ),
    ).toBeInTheDocument()
  })

  it("an admin of the event's group gets the next step too, and joins as the organizer does (#70, QA-A085)", async () => {
    const { onJoin } = await renderAction(
      { approvalMode: "approval", canManage: true, group: { id: "g1", name: "Deskovkáři" } },
      { viewer: jakub, organizerAction: nextStep },
    )

    expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
    // they decide the requests, so no request to themselves: „Jdu taky“ outline beside the step,
    // as the organizer's (N39)
    expect(screen.queryByRole("button", { name: "Poslat žádost" })).toBeNull()
    const join = screen.getByRole("button", { name: "Jdu taky" })
    expect(join).toHaveAttribute("data-variant", "outline")
    await userEvent.click(join)
    expect(onJoin).toHaveBeenCalledOnce()
    // Moje akce › Pořádám is the organizer's own list, not theirs
    expect(screen.queryByRole("link", { name: "Moje akce › Pořádám" })).toBeNull()
  })

  it("joining in progress: „Přijdu“ is disabled", async () => {
    await renderAction({}, { isPending: true })

    expect(screen.getByRole("button", { name: "Přijdu" })).toBeDisabled()
  })

  it("once in, leaving is a quiet menu item, never a button of its own", async () => {
    await renderAction({ approvalMode: "approval", myParticipation: "approved" })

    await openLeave()
    expect(screen.getByRole("dialog", { name: "Odhlásit se z akce?" })).toBeInTheDocument()
  })

  it("a full event points to similar events nearby, for a visitor too", async () => {
    await renderAction({ isFull: true, freeSpots: 0, approvedCount: 12 }, { viewer: null })

    expect(screen.getByRole("link", { name: "Podobné akce v okolí" })).toBeInTheDocument()
  })

  it("sending a request is still the one primary action", async () => {
    await renderAction({ approvalMode: "approval" })

    expect(screen.getByRole("button", { name: "Poslat žádost" })).toHaveAttribute(
      "data-variant",
      "default",
    )
  })

  it("the organizer going to their own event isn't told where its changes show", async () => {
    await renderAction({ myParticipation: "approved" }, { viewer: organizer })

    expect(screen.getByRole("button", { name: "Jdu · koná se" })).toBeInTheDocument()
    expect(screen.queryByText(/Změny akce uvidíš/)).not.toBeInTheDocument()
  })

  describe("my place is not the event happening (PO-06, #533)", () => {
    it("below the minimum: „Jdu · chybí 2 do minima“ and why to share it", async () => {
      await renderAction({ myParticipation: "approved", approvedCount: 2, missingToMin: 2 })

      // the page's bar lays these out: why to share on its line, the state after its share (#538)
      expect(screen.getByRole("button", { name: "Jdu · chybí 2 do minima" })).toHaveAttribute(
        "data-participation",
        "leave",
      )
      expect(
        screen.getByText("Chybí 2 lidi – pošli odkaz kamarádům.").closest("[data-participation]"),
      ).toHaveAttribute("data-participation", "state")
      // the next step stands in for where changes show, so the phone's bar stays short
      expect(screen.queryByText(/Změny akce uvidíš/)).not.toBeInTheDocument()
    })

    it("right after joining an event still short, the flash asks to share too", async () => {
      const request = aRequest()
      await renderWithRouter(
        <Page
          event={{ approvedCount: 1, missingToMin: 3 }}
          request={() => request.promise}
          answer="approved"
          numbersAfter={{ approvedCount: 2, missingToMin: 2 }}
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))
      await act(async () => {
        request.resolve()
        await request.promise
      })

      expect(await screen.findByText("Máš místo. Parta je o jednoho větší.")).toBeInTheDocument()
      expect(screen.getByText("Chybí 2 lidi – pošli odkaz kamarádům.")).toBeInTheDocument()
    })

    // #556: the API's missingToMin counts the people outside the app too
    it("people outside the app fill the minimum: „Jdu · koná se“, no nudge", async () => {
      await renderAction({
        myParticipation: "approved",
        approvedCount: 2,
        offAppCount: 2,
        missingToMin: 0,
      })

      expect(screen.getByText("Jdu · koná se")).toBeInTheDocument()
      expect(screen.queryByText(/pošli odkaz/)).not.toBeInTheDocument()
    })

    // the organizer signed up for their own event: their next step is the one „Sdílet odkaz“
    it("who manages it gets their action, not the nudge beside it", async () => {
      await renderAction(
        { myParticipation: "approved", approvedCount: 2, missingToMin: 2, canManage: true },
        { viewer: organizer, organizerAction: nextStep },
      )

      expect(screen.getByText("Jdu · chybí 2 do minima")).toBeInTheDocument()
      expect(screen.queryByText(/pošli odkaz/)).not.toBeInTheDocument()
      expect(screen.getAllByRole("button", { name: "Sdílet odkaz" })).toHaveLength(1)
    })

    it("a request is no place yet: no nudge", async () => {
      await renderAction({ myParticipation: "pending", approvedCount: 2, missingToMin: 2 })

      expect(screen.queryByText(/pošli odkaz/)).not.toBeInTheDocument()
    })
  })

  describe("while the request is on its way (as „Zrušit akci?“)", () => {
    it("the dialog waits for the answer, then the new state takes the focus", async () => {
      const request = aRequest()
      await renderWithRouter(
        <Page
          event={{ approvalMode: "approval" }}
          request={() => request.promise}
          answer="pending"
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Poslat žádost" }))
      const dialog = screen.getByRole("dialog", { name: "Poslat žádost o účast?" })
      await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))
      // still open, and the request can't go twice
      expect(screen.getByRole("dialog", { name: "Poslat žádost o účast?" })).toBe(dialog)
      await waitFor(() =>
        expect(within(dialog).getByRole("button", { name: "Poslat žádost" })).toBeDisabled(),
      )

      await act(async () => {
        request.resolve()
        await request.promise
      })

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      // not left on <body>: the button used is gone, its result is read out
      const state = document.querySelector<HTMLElement>("[data-slot=alert]")!.parentElement!
      expect(state).toHaveFocus()
      expect(state).toHaveTextContent("Rozhodnutí uvidíš tady a v Mých akcích.")
    })

    it("a failed request keeps the dialog open to try again (the page's toast says why)", async () => {
      const request = aRequest()
      await renderWithRouter(
        <Page
          event={{ approvalMode: "approval" }}
          request={() => request.promise}
          answer="pending"
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Poslat žádost" }))
      const dialog = screen.getByRole("dialog", { name: "Poslat žádost o účast?" })
      await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))
      await act(async () => {
        request.reject(new Error("Akce je plná."))
        await request.promise.catch(() => undefined)
      })

      expect(screen.getByRole("dialog", { name: "Poslat žádost o účast?" })).toBe(dialog)
      expect(within(dialog).getByRole("button", { name: "Poslat žádost" })).toBeEnabled()
      expect(screen.queryByText("Čeká na schválení")).not.toBeInTheDocument()
    })

    it("after „Přijdu“ the focus moves to „Máš místo“, which says where changes show", async () => {
      await renderWithRouter(
        <Page
          event={{}}
          request={() => Promise.resolve()}
          answer="approved"
          // the fixture is at its minimum (4); this place is the fifth
          numbersAfter={{ approvedCount: 5 }}
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))

      const state = (
        await screen.findByText("Máš místo. Parta je o jednoho větší.")
      ).closest<HTMLElement>("[tabindex='-1']")!
      await waitFor(() => expect(state).toHaveFocus())
      expect(state).toHaveTextContent("Změny akce uvidíš tady a v Mých akcích.")
      // the „ty“ dot fills in right after joining
      expect(state.querySelector("[data-slot=logo-self]")?.getAttribute("class")).toMatch(
        /motion-safe:animate-in/,
      )
    })

    // DESIGN.md › Máš místo: the thanks only when this very place reached the minimum
    it("the place that reaches the minimum is thanked for it", async () => {
      await renderWithRouter(
        <Page
          event={{ approvedCount: 3, minParticipants: 4, missingToMin: 1, freeSpots: 9 }}
          request={() => Promise.resolve()}
          answer="approved"
          numbersAfter={{ approvedCount: 4, missingToMin: 0, freeSpots: 8 }}
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))

      expect(
        await screen.findByText("Díky tobě se akce koná – sešli se 4 lidé, minimum je 4."),
      ).toBeInTheDocument()
      expect(screen.queryByText(/Změny akce uvidíš/)).not.toBeInTheDocument()
    })

    // the page's numbers are from before the click; the API's answer decides
    it("the thanks is there as soon as the place shows, not one render later (cache first)", async () => {
      await renderWithRouter(
        <Page
          event={{ approvedCount: 3, minParticipants: 4, missingToMin: 1, freeSpots: 9 }}
          request={() => Promise.resolve()}
          answer="approved"
          numbersAfter={{ approvedCount: 4, missingToMin: 0, freeSpots: 8 }}
          isCacheFirst
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))

      // the place shows while `onJoin` is still out: the right line must be there already
      await screen.findByText("Máš místo. Parta je o jednoho větší.")
      expect(
        screen.getByText("Díky tobě se akce koná – sešli se 4 lidé, minimum je 4."),
      ).toBeInTheDocument()
      expect(screen.queryByText(/Změny akce uvidíš/)).not.toBeInTheDocument()
    })

    it("someone else reached the minimum meanwhile: no thanks, though the page said „chybí 1“", async () => {
      await renderWithRouter(
        <Page
          event={{ approvedCount: 3, minParticipants: 4, missingToMin: 1, freeSpots: 9 }}
          request={() => Promise.resolve()}
          answer="approved"
          numbersAfter={{ approvedCount: 5, missingToMin: 0, freeSpots: 7 }}
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))

      expect(await screen.findByText("Změny akce uvidíš tady a v Mých akcích.")).toBeInTheDocument()
      expect(screen.queryByText(/Díky tobě/)).not.toBeInTheDocument()
    })

    it("someone else left meanwhile and this place reached the minimum: thanked", async () => {
      await renderWithRouter(
        <Page
          event={{ approvedCount: 4, minParticipants: 6, missingToMin: 2, freeSpots: 8 }}
          request={() => Promise.resolve()}
          answer="approved"
          numbersAfter={{ approvedCount: 6, missingToMin: 0, freeSpots: 6 }}
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))

      expect(
        await screen.findByText("Díky tobě se akce koná – sešlo se 6 lidí, minimum je 6."),
      ).toBeInTheDocument()
    })

    it("a place past the minimum is not thanked", async () => {
      await renderWithRouter(
        <Page
          event={{ approvedCount: 5, minParticipants: 4, missingToMin: 0, freeSpots: 7 }}
          request={() => Promise.resolve()}
          answer="approved"
          numbersAfter={{ approvedCount: 6, freeSpots: 6 }}
        />,
      )

      await userEvent.click(screen.getByRole("button", { name: "Přijdu" }))

      expect(await screen.findByText("Změny akce uvidíš tady a v Mých akcích.")).toBeInTheDocument()
      expect(screen.queryByText(/Díky tobě/)).not.toBeInTheDocument()
    })

    it("after leaving the focus moves back to „Přijdu“", async () => {
      await renderWithRouter(
        <Page
          event={{ myParticipation: "approved" }}
          request={() => Promise.resolve()}
          answer={null}
        />,
      )

      await openLeave()
      const dialog = screen.getByRole("dialog", { name: "Odhlásit se z akce?" })
      await userEvent.click(within(dialog).getByRole("button", { name: "Odhlásit se" }))

      await waitFor(() => expect(screen.getByRole("button", { name: "Přijdu" })).toHaveFocus())
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })
  })
})

// PO-08 (#547): a full event isn't a dead end
describe("ParticipationAction: waiting for a place", () => {
  const full = { isFull: true, freeSpots: 0, approvedCount: 12 }

  const renderWaitlist = async (event: Partial<EventDetail>, viewer: Viewer | null = jakub) => {
    const waitlist = {
      isPending: false,
      onJoin: vi.fn().mockResolvedValue(undefined),
      onLeave: vi.fn().mockResolvedValue(undefined),
    }
    await renderWithRouter(
      <ParticipationAction
        event={anEventDetail(event)}
        viewer={viewer}
        signInFrom="/akce/e1"
        isPending={false}
        onJoin={vi.fn()}
        onLeave={vi.fn()}
        waitlist={waitlist}
        myEventStars={null}
        now={before}
      />,
    )
    return waitlist
  }

  it("a visitor at a full event can wait too: sign in, and back with ?cekat=1 (QA-A008)", async () => {
    const waitlist = await renderWaitlist(full, null)

    expect(screen.queryByRole("button", { name: "Plno" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Čekat na místo" })).toHaveAttribute(
      "href",
      "/login?from=%2Fakce%2Fe1%3Fcekat%3D1",
    )
    expect(
      screen.getByText(/^Akce je plná\. .* Dostane ho, kdo se přihlásí první\.$/),
    ).toBeInTheDocument()
    // who already has a place or a request still gets back to it
    expect(screen.getByRole("link", { name: "Přihlas se k účtu" })).toBeInTheDocument()
    expect(waitlist.onJoin).not.toHaveBeenCalled()
  })

  it("a full event offers „Čekat na místo“ instead of a disabled „Plno“, similar events stay", async () => {
    const waitlist = await renderWaitlist(full)

    expect(screen.queryByRole("button", { name: "Plno" })).not.toBeInTheDocument()
    expect(
      screen.getByText(/^Akce je plná\. .* Dostane ho, kdo se přihlásí první\.$/),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Podobné akce v okolí" })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Čekat na místo" }))
    expect(waitlist.onJoin).toHaveBeenCalledTimes(1)
  })

  describe("until a day before the start", () => {
    const ahead = { ...full, startsAt: new Date(before.getTime() + 24 * 60 * 60 * 1000) }

    it("the offer says the place comes by itself to who is next", async () => {
      await renderWaitlist(ahead)

      expect(
        screen.getByText(
          "Akce je plná. Až se uvolní místo a budeš na řadě, dostaneš ho automaticky.",
        ),
      ).toBeInTheDocument()
    })

    it("so does the line for someone already waiting", async () => {
      await renderWaitlist({ ...ahead, isOnWaitlist: true })

      expect(
        screen.getByText("Až budeš na řadě, dostaneš místo automaticky a dáme ti vědět."),
      ).toBeInTheDocument()
    })
  })

  it("with approval too: waiting comes before the request", async () => {
    await renderWaitlist({ ...full, approvalMode: "approval" })

    expect(screen.getByRole("button", { name: "Čekat na místo" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Poslat žádost" })).not.toBeInTheDocument()
  })

  it("waiting: „Čekám na místo“, first come first served, and the way out", async () => {
    const waitlist = await renderWaitlist({ ...full, isOnWaitlist: true })

    expect(screen.getByText("Čekám na místo")).toBeInTheDocument()
    expect(
      screen.getByText("Až se místo uvolní, dáme ti vědět. Dostane ho, kdo se přihlásí první."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Čekat na místo" })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Nečekat na místo" }))
    expect(waitlist.onLeave).toHaveBeenCalledTimes(1)
  })

  it("after „Čekat na místo“ the focus goes to the new state, not to the page", async () => {
    function Page() {
      const [detail, setDetail] = useState(() => anEventDetail(full))
      return (
        <ParticipationAction
          event={detail}
          viewer={jakub}
          signInFrom="/akce/e1"
          isPending={false}
          onJoin={vi.fn()}
          onLeave={vi.fn()}
          waitlist={{
            isPending: false,
            onJoin: () => {
              setDetail({ ...detail, isOnWaitlist: true })
              return Promise.resolve()
            },
            onLeave: vi.fn(),
          }}
          myEventStars={null}
          now={before}
        />
      )
    }
    await renderWithRouter(<Page />)

    await userEvent.click(screen.getByRole("button", { name: "Čekat na místo" }))

    await waitFor(() => expect(screen.getByText("Čekám na místo").closest("p")).toHaveFocus())
  })

  it("the place waited for is free: „Přijdu“ takes it, or let go of the waiting", async () => {
    const waitlist = await renderWaitlist({ isOnWaitlist: true })

    expect(screen.getByRole("button", { name: "Přijdu" })).toBeInTheDocument()
    // review #550: why „Přijdu“ is suddenly there
    expect(
      screen.getByText("Uvolnilo se místo. Dostane ho, kdo se přihlásí první."),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Nečekat na místo" }))
    expect(waitlist.onLeave).toHaveBeenCalledTimes(1)
  })

  it("while „Nečekat na místo“ runs, „Přijdu“ waits too (QA-A093)", async () => {
    await renderWithRouter(
      <ParticipationAction
        event={anEventDetail({ isOnWaitlist: true })}
        viewer={jakub}
        signInFrom="/akce/e1"
        isPending={false}
        onJoin={vi.fn()}
        onLeave={vi.fn()}
        waitlist={{ isPending: true, onJoin: vi.fn(), onLeave: vi.fn() }}
        myEventStars={null}
        now={before}
      />,
    )

    expect(screen.getByRole("button", { name: "Přijdu" })).toBeDisabled()
  })

  it("with approval nobody gets the place by being first: the request, the organizer decides (#455)", async () => {
    await renderWaitlist({ ...full, approvalMode: "approval", isOnWaitlist: true })
    expect(
      screen.getByText(
        "Až se místo uvolní, dáme ti vědět. Pak pošleš žádost a rozhodne organizátor.",
      ),
    ).toBeInTheDocument()
    cleanup()

    await renderWaitlist({ approvalMode: "approval", isOnWaitlist: true })
    expect(
      screen.getByText("Uvolnilo se místo. Pošli žádost, rozhodne organizátor."),
    ).toBeInTheDocument()
    expect(screen.queryByText(/přihlásí první/)).not.toBeInTheDocument()
  })

  it("not waiting: a free place says nothing about a freed one", async () => {
    await renderWaitlist({ isOnWaitlist: false })

    expect(screen.queryByText(/Uvolnilo se místo/)).not.toBeInTheDocument()
  })

  it("who manages the event raises the maximum instead: just „Plno“", async () => {
    await renderWaitlist({ ...full, canManage: true }, organizer)

    expect(screen.getByRole("button", { name: "Plno" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Čekat na místo" })).not.toBeInTheDocument()
  })

  it("a place or a request wins over the waiting", async () => {
    await renderWaitlist({ ...full, myParticipation: "approved", isOnWaitlist: false })

    expect(screen.getByRole("button", { name: /^Jdu/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /na místo/ })).not.toBeInTheDocument()
  })
})
