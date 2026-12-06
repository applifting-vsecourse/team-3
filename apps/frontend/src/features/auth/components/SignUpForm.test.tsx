import { useState } from "react"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { SignUpForm } from "@/features/auth/components/SignUpForm"
import type { PasswordCheck } from "@/features/auth/lib/password"

// The strength estimator stands in for the real one (its own tests use the
// dictionaries): here it is about what the form shows, and when.
const estimator = vi.hoisted(() => ({
  checkPassword: vi.fn<(password: string, userInputs: string[]) => PasswordCheck>(),
  load: vi.fn<() => void>(),
}))
vi.mock("@/features/auth/lib/load-password-checker", () => ({
  loadPasswordChecker: () => {
    estimator.load()
    return Promise.resolve({ checkPassword: estimator.checkPassword })
  },
  preloadPasswordChecker: () => estimator.load(),
}))

beforeEach(() => {
  estimator.checkPassword.mockReset()
  estimator.checkPassword.mockReturnValue({ score: 4, warning: null, suggestions: [] })
  estimator.load.mockClear()
})

afterEach(() => {
  // the spies on scrollIntoView
  vi.restoreAllMocks()
})

// the consents' labels carry a link (#153), which needs a router
const renderForm = async () => {
  const onSubmit = vi.fn()
  await renderWithRouter(
    <SignUpForm
      isLoading={false}
      onSubmit={onSubmit}
    />,
  )
  return { onSubmit }
}

const adult = () => screen.getByRole("checkbox", { name: "Je mi alespoň 18 let" })
const terms = () => screen.getByRole("checkbox", { name: /^Souhlasím s podmínkami užívání/ })
const privacy = () =>
  screen.getByRole("checkbox", { name: /^Beru na vědomí zpracování osobních údajů/ })
const submit = () => userEvent.click(screen.getByRole("button", { name: "Zaregistrovat se" }))

type Filled = {
  firstName?: string
  nickname?: string
  password?: string
  repeated?: string
  hasConsents?: boolean
}

const fill = async ({
  firstName = "Jana",
  nickname = "Janča",
  password = "hobbyhub2026",
  repeated = password,
  hasConsents = true,
}: Filled = {}) => {
  await userEvent.type(screen.getByLabelText("Jméno *"), firstName)
  await userEvent.type(screen.getByLabelText("Příjmení *"), "Malá")
  await userEvent.type(screen.getByLabelText("Přezdívka *"), nickname)
  await userEvent.type(screen.getByLabelText("E-mail *"), "jana@example.com")
  await userEvent.type(screen.getByLabelText("Heslo *"), password)
  await userEvent.type(screen.getByLabelText("Heslo znovu *"), repeated)
  if (hasConsents) {
    await userEvent.click(adult())
    await userEvent.click(terms())
    await userEvent.click(privacy())
  }
}

describe("SignUpForm (B-010, #153)", () => {
  describe("errors stay on screen (#291)", () => {
    it("a failed submit scrolls to the first invalid field and focuses it once the scroll ends", async () => {
      await renderForm()
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")

      await submit()

      const name = screen.getByLabelText("Jméno *")
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce())
      expect(scrollIntoView.mock.contexts[0]).toBe(name)
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" })
      expect(name).not.toHaveFocus()

      window.dispatchEvent(new Event("scrollend"))

      expect(name).toHaveFocus()
    })

    it("the server's answer comes into view as an alert, read out by a screen reader", async () => {
      // the page shows the API's refusal once the sign-up comes back
      function SignUpPage() {
        const [errorMessage, setErrorMessage] = useState<string | null>(null)
        return (
          <SignUpForm
            isLoading={false}
            errorMessage={errorMessage}
            onSubmit={() =>
              setErrorMessage("Účet s tímto e-mailem už existuje. Přihlas se, nebo si obnov heslo.")
            }
          />
        )
      }
      await renderWithRouter(<SignUpPage />)
      await fill()
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")

      await submit()

      const alert = await screen.findByRole("alert")
      expect(alert).toHaveTextContent("Účet s tímto e-mailem už existuje.")
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce())
      expect(scrollIntoView.mock.contexts[0]).toBe(alert)
    })
  })

  it("asks for the first name, surname, nickname, the e-mail, the password twice and both consents", async () => {
    await renderForm()

    expect(screen.getAllByRole("textbox").map((input) => input.getAttribute("name"))).toEqual([
      "firstName",
      "lastName",
      "nickname",
      "email",
    ])
    // #346: who sees the nickname and who the full name
    expect(screen.getByLabelText("Přezdívka *")).toHaveAccessibleDescription(
      /^Pod přezdívkou tě uvidí všichni\. Celé jméno jen přátelé/,
    )
    expect(screen.getByLabelText("Heslo *")).toHaveAttribute("type", "password")
    expect(screen.getByLabelText("Heslo znovu *")).toHaveAttribute("type", "password")
    expect(terms()).not.toBeChecked()
    expect(privacy()).not.toBeChecked()
    // a screen reader says both are required
    expect(terms()).toBeRequired()
    expect(privacy()).toBeRequired()
  })

  it("links the consents to their pages, opening in a new tab", async () => {
    await renderForm()

    const termsLink = screen.getByRole("link", { name: /^podmínkami užívání/ })
    expect(termsLink).toHaveAttribute("href", "/podminky")
    expect(termsLink).toHaveAttribute("target", "_blank")
    expect(screen.getByRole("link", { name: /^zpracování osobních údajů/ })).toHaveAttribute(
      "href",
      "/ochrana-osobnich-udaju",
    )
  })

  it("clicking a consent's link doesn't tick it", async () => {
    await renderForm()

    // a plain click, as a browser sends it: user-event clicks a label's
    // control from anything inside the label, a link included
    fireEvent.click(screen.getByRole("link", { name: /^podmínkami užívání/ }))

    expect(terms()).not.toBeChecked()
  })

  it("a weak password is refused before sending, saying the rule", async () => {
    const { onSubmit } = await renderForm()

    await fill({ password: "heslo-bez-cisla" })
    await submit()

    expect(
      await screen.findByText("Heslo musí mít aspoň 10 znaků a obsahovat písmeno i číslici."),
    ).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("passwords that differ are refused: „Hesla se neshodují“", async () => {
    const { onSubmit } = await renderForm()

    // the consents are missing too: the mismatch shows all the same
    await fill({ repeated: "hobbyhub2027", hasConsents: false })
    await submit()

    expect(await screen.findByText("Hesla se neshodují")).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("„Hesla se neshodují“ goes away once the first password is changed to match", async () => {
    await renderForm()

    await fill({ password: "hobbyhub2026", repeated: "hobbyhub2027" })
    await submit()
    expect(await screen.findByText("Hesla se neshodují")).toBeInTheDocument()

    const password = screen.getByLabelText("Heslo *")
    await userEvent.clear(password)
    await userEvent.type(password, "hobbyhub2027")

    expect(screen.queryByText("Hesla se neshodují")).not.toBeInTheDocument()
  })

  it("doesn't send without both consents, saying what's missing", async () => {
    const { onSubmit } = await renderForm()

    await fill({ hasConsents: false })
    await userEvent.click(terms())
    await submit()

    expect(
      await screen.findByText("Potvrď, že bereš na vědomí zpracování osobních údajů"),
    ).toBeInTheDocument()
    expect(
      screen.queryByText("Bez souhlasu s podmínkami užívání se zaregistrovat nejde"),
    ).not.toBeInTheDocument()
    expect(privacy()).toHaveAttribute("aria-invalid", "true")
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("refuses registration until age confirmation is checked", async () => {
    const { onSubmit } = await renderForm()
    await fill()
    await userEvent.click(adult())
    await submit()
    expect(await screen.findByText("Potvrď, že ti je alespoň 18 let")).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
    await userEvent.click(adult())
    await submit()
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ ageConfirmed: true }))
  })

  it("a name with characters that don't belong in it is refused, saying which", async () => {
    const { onSubmit } = await renderForm()

    await fill({ firstName: "Jana <3" })
    await submit()

    expect(
      await screen.findByText(
        "Znak „<“ do jména nepatří. Jméno může obsahovat jen písmena, mezery, pomlčky, apostrofy a tečky.",
      ),
    ).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("a nickname with characters that don't belong in it is refused, saying which (#346)", async () => {
    const { onSubmit } = await renderForm()

    await fill({ nickname: "Janča <3" })
    await submit()

    expect(await screen.findByText(/^Znak „<“ do přezdívky nepatří\./)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  describe("password strength (#153)", () => {
    it("says what the password lacks for the rule after a pause in typing, in words a screen reader hears", async () => {
      await renderForm()
      const status = screen.getByRole("status")
      expect(status).toHaveAttribute("aria-live", "polite")
      expect(status).toBeEmptyDOMElement()

      await userEvent.type(screen.getByLabelText("Heslo *"), "heslo")
      // not at every key: a screen reader would hear each one
      expect(status).toBeEmptyDOMElement()

      await waitFor(() =>
        expect(status).toHaveTextContent("Síla hesla: slabé. Ještě 5 znaků. Přidej číslici."),
      )
      // the rule is checked without the estimator
      expect(estimator.checkPassword).not.toHaveBeenCalled()
    })

    it("once the rule is met, the level is the estimator's, with advice while it isn't strong", async () => {
      await renderForm()
      const status = screen.getByRole("status")
      const password = screen.getByLabelText("Heslo *")

      estimator.checkPassword.mockReturnValue({
        score: 1,
        warning: "Tohle je běžné heslo.",
        suggestions: ["Přidej další, méně běžné slovo.", "Vynech řady jako „abc“ nebo „123“."],
      })
      await userEvent.type(password, "heslo12345")
      await waitFor(() =>
        expect(status).toHaveTextContent(
          "Síla hesla: slabé. Tohle je běžné heslo. Přidej další, méně běžné slovo.",
        ),
      )

      estimator.checkPassword.mockReturnValue({ score: 3, warning: null, suggestions: [] })
      await userEvent.type(password, "kolo")
      await waitFor(() =>
        expect(status).toHaveTextContent("Síla hesla: dobré. Silnější bude s dalším slovem."),
      )

      estimator.checkPassword.mockReturnValue({ score: 4, warning: null, suggestions: [] })
      await userEvent.type(password, " jede po silnici")
      await waitFor(() => expect(status).toHaveTextContent(/^Síla hesla: silné\.$/))
    })

    it("knows the name and the e-mail, so a password made of them is weak", async () => {
      await renderForm()

      await userEvent.type(screen.getByLabelText("Jméno *"), "Jana")
      await userEvent.type(screen.getByLabelText("Příjmení *"), "Nováková")
      await userEvent.type(screen.getByLabelText("E-mail *"), "jana.novakova@example.com")
      await userEvent.type(screen.getByLabelText("Heslo *"), "novakova2026")

      await waitFor(() =>
        expect(estimator.checkPassword).toHaveBeenCalledWith(
          "novakova2026",
          expect.arrayContaining(["jana", "nováková", "novakova", "jana.novakova", "hobbyhub"]),
        ),
      )
    })

    it("starts loading the estimator when the field gets focus", async () => {
      await renderForm()
      expect(estimator.load).not.toHaveBeenCalled()

      await userEvent.click(screen.getByLabelText("Heslo *"))

      expect(estimator.load).toHaveBeenCalled()
    })

    it("goes away at once when the password is deleted", async () => {
      await renderForm()
      const status = screen.getByRole("status")
      const password = screen.getByLabelText("Heslo *")

      await userEvent.type(password, "heslo")
      await waitFor(() => expect(status).toHaveTextContent("Síla hesla: slabé."))

      await userEvent.clear(password)
      expect(status).toBeEmptyDOMElement()
      // and doesn't come back with the next password's first character
      await userEvent.type(password, "x")
      expect(status).toBeEmptyDOMElement()
    })
  })

  describe("room for the password strength (#199)", () => {
    const area = () => document.querySelector('[data-slot="password-strength"]')
    const bar = () => document.querySelector('[data-slot="password-strength-bar"]')
    const room = () => document.querySelector('[data-slot="password-strength-room"]')

    it("takes no room under the password until the first character, yet the live region is there", async () => {
      await renderForm()

      // out of the flow, so the form item's gap doesn't count it either
      expect(area()).toHaveClass("sr-only")
      expect(bar()).toBeNull()
      expect(room()).toBeNull()
      const status = screen.getByRole("status")
      expect(status).toHaveAttribute("aria-live", "polite")
      expect(area()).toContainElement(status)
    })

    it("appears whole with the first character and keeps its parts while the verdict changes", async () => {
      await renderForm()
      const status = screen.getByRole("status")
      const password = screen.getByLabelText("Heslo *")

      await userEvent.type(password, "h")
      // at once, before the pause that brings the verdict: the bar (empty yet)
      // and the room for the verdict with two lines of advice
      expect(area()).not.toHaveClass("sr-only")
      const shownBar = bar()
      const shownRoom = room()
      expect(shownBar?.children).toHaveLength(4)
      expect(shownBar?.querySelectorAll(".bg-foreground")).toHaveLength(0)
      expect(shownRoom).toHaveClass("invisible")
      expect(shownRoom).toHaveAttribute("aria-hidden")
      expect(shownRoom?.querySelectorAll("br")).toHaveLength(2)
      // three lines, each a no-break space: a line of a plain space alone
      // would have no height and the room would hold only two lines
      expect(shownRoom?.textContent).toBe("\u00a0".repeat(3))
      expect(status).toBeEmptyDOMElement()

      await waitFor(() => expect(status).toHaveTextContent("Síla hesla: slabé."))
      expect(bar()).toBe(shownBar)
      expect(room()).toBe(shownRoom)

      // strong has no advice: the room stays all the same
      estimator.checkPassword.mockReturnValue({ score: 4, warning: null, suggestions: [] })
      await userEvent.type(password, "eslo jede po silnici 2026")
      await waitFor(() => expect(status).toHaveTextContent(/^Síla hesla: silné\.$/))
      expect(room()).toBe(shownRoom)
      expect(shownBar?.querySelectorAll(".bg-foreground")).toHaveLength(4)
    })

    it("stays when the password is deleted, so retyping doesn't move the form", async () => {
      await renderForm()
      const password = screen.getByLabelText("Heslo *")

      await userEvent.type(password, "heslo")
      await userEvent.clear(password)

      expect(area()).not.toHaveClass("sr-only")
      expect(screen.getByRole("status")).toBeEmptyDOMElement()
      expect(bar()?.querySelectorAll(".bg-foreground")).toHaveLength(0)
      expect(room()).not.toBeNull()
    })
  })

  it("sends the first name, surname and nickname (#346), the e-mail, the password and the consents, not the repeated password", async () => {
    const { onSubmit } = await renderForm()

    await fill()
    await submit()

    expect(onSubmit).toHaveBeenCalledWith({
      firstName: "Jana",
      lastName: "Malá",
      nickname: "Janča",
      email: "jana@example.com",
      password: "hobbyhub2026",
      termsAccepted: true,
      privacyAcknowledged: true,
      ageConfirmed: true,
    })
  })

  // as tall as the event form's (44 px, a comfortable tap), not the kit's 36/40 px
  it("has fields and a button the size of the event form's", async () => {
    await renderForm()

    for (const label of [
      "Jméno *",
      "Příjmení *",
      "Přezdívka *",
      "E-mail *",
      "Heslo *",
      "Heslo znovu *",
    ]) {
      expect(screen.getByLabelText(label)).toHaveClass("h-11")
      // the „ *“ is for the eye, a screen reader hears „povinné“ (review #395)
      expect(screen.getByLabelText(label)).toHaveAttribute("aria-required", "true")
    }
    expect(screen.getByRole("button", { name: "Zaregistrovat se" })).toHaveClass("h-11")
  })
})
