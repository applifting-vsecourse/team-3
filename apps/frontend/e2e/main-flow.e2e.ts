import { expect, test, type Browser, type Page } from "@playwright/test"

const PASSWORD = "hobbyhub-e2e-2026"

/** A browser of their own, as two people have. Only our app: no map tiles, no address search. */
async function newVisitor(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  await context.route(
    (url) => url.protocol.startsWith("http") && url.hostname !== "localhost",
    (route) => route.abort(),
  )
  return context.newPage()
}

/** Signs up on the page the visitor is on, opens the link from the e-mail and skips the wizard. */
async function signUp(page: Page, person: { firstName: string; lastName: string; email: string }) {
  await page.getByLabel("Jméno *").fill(person.firstName)
  await page.getByLabel("Příjmení *").fill(person.lastName)
  await page.getByLabel("Přezdívka *").fill(person.firstName)
  await page.getByLabel("E-mail *").fill(person.email)
  await page.getByLabel("Heslo *").fill(PASSWORD)
  await page.getByLabel("Heslo znovu *").fill(PASSWORD)
  for (const consent of [/alespoň 18 let/, /Souhlasím s/, /Beru na vědomí/]) {
    await page.getByRole("checkbox", { name: consent }).check()
  }
  await page.getByRole("button", { name: "Zaregistrovat se" }).click()

  await expect(page.getByRole("heading", { name: "Ověř si e-mail" })).toBeVisible()
  await page.getByRole("button", { name: "Otevřít e-mail (simulace)" }).click()
  await page.getByRole("dialog").frameLocator("iframe").getByRole("link").first().click()

  await page.getByRole("button", { name: "Teď ne" }).click()
  await page.getByRole("button", { name: "Odejít bez uložení" }).click()
}

/** The new-event form with nothing but what it requires. Ends on the event's detail. */
async function createEvent(page: Page, title: string) {
  await page.getByLabel("Název akce *").fill(title)
  await page.getByLabel("Aktivita *").click()
  await page.getByRole("option", { name: "Deskové hry" }).click()
  await page.getByLabel("Adresa *").fill("Křižíkova 52, Praha 8")
  await page.getByRole("button", { name: "Umístit špendlík do středu mapy" }).click()
  await page.getByRole("button", { name: "Datum *" }).click()
  // the last day of the next month is never today nor over
  await page.getByRole("button", { name: /další měsíc/i }).click()
  await page.getByRole("gridcell").getByRole("button").last().click()
  await page.getByLabel("Začátek *").fill("18:00")
  await page.getByLabel("Minimum *").fill("2")
  await page.getByRole("button", { name: "Zveřejnit akci" }).click()

  await expect(page.getByRole("dialog", { name: "Akce je venku" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible()
}

test("registrace → akce → Přijdu: organizátor vidí, kdo přijde", async ({ browser }) => {
  // another run on the same database must not meet the accounts of the last run
  const run = `${Date.now().toString(36)}-${test.info().project.name}`
  const organizer = await newVisitor(browser)
  const participant = await newVisitor(browser)

  await test.step("organizátorka se zaregistruje a založí akci", async () => {
    await organizer.goto("/signup?from=/akce/nova")
    await signUp(organizer, {
      firstName: "Olga",
      lastName: "Organizátorka",
      email: `e2e-olga-${run}@example.com`,
    })
    await createEvent(organizer, `Deskovky ${run}`)
  })
  const eventPath = new URL(organizer.url()).pathname

  await test.step("návštěvník se zaregistruje z detailu akce, vrátí se na něj a klikne na Přijdu", async () => {
    await participant.goto(eventPath)
    await participant.getByRole("link", { name: "Přihlásit se na akci" }).click()
    await participant.getByRole("link", { name: /Zaregistruj se/ }).click()
    await signUp(participant, {
      firstName: "Petr",
      lastName: "Účastník",
      email: `e2e-petr-${run}@example.com`,
    })
    await expect(participant).toHaveURL(new RegExp(eventPath))
    await participant.getByRole("button", { name: "Přijdu" }).click()
    await expect(participant.getByRole("button", { name: /^Jdu/ })).toBeVisible()
  })

  await test.step("organizátorka ho vidí mezi účastníky", async () => {
    await organizer.reload()
    const participants = organizer.getByRole("region", { name: "Účastníci (1)" })
    await expect(participants.getByText("Petr Účastník")).toBeVisible()
  })
})
