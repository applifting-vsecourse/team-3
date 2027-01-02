import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Check, RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { Plans, PremiumStatus } from "@/features/premium/api/premiumSchemas"
import { PlusPeriodToggle } from "@/features/premium/components/plus/PlusPeriodToggle"
import {
  formatPlanDay,
  formatPrice,
  plusPriceLabel,
  plusRefillSentence,
  plusYearSavingLabel,
  PRODUCT_SEARCH,
  TEST_PAYMENT,
  toppingDaysLabel,
  toppingFirstSentence,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"
import { membersOnlyEventsCount } from "@/features/premium/lib/starterCopy"

type Row = { label: string; free: ReactNode; plus: ReactNode }

const yes = (
  <>
    <Check
      aria-hidden
      className="size-4"
    />
    <span className="sr-only">Ano</span>
  </>
)

const rowsOf = (plans: Plans): Row[] => [
  { label: "Hledat akce a skupiny, chodit na ně", free: yes, plus: yes },
  { label: "Pořádat akce a zakládat skupiny", free: yes, plus: yes },
  {
    label: `Topování akce (mezi prvními ve své lokalitě až ${toppingDaysLabel(plans.toppingDays)}, nejdéle do začátku akce)`,
    free: `Na začátek ${plans.starterToppings} zdarma, další za ${formatPrice(plans.prices.topping)}`,
    plus: `${plans.plusToppingsPerMonth} každý měsíc v ceně, další za ${formatPrice(plans.prices.topping)}`,
  },
  {
    label: `Promování akce (lidem se stejným zájmem v okolí ji ukážeme se štítkem „Promováno“ až ${toppingDaysLabel(plans.promotionDays)}, nejdéle do začátku akce)`,
    free: `Na začátek ${plans.starterPromotions} zdarma, další za ${formatPrice(plans.prices.promotion)}`,
    plus: `${plans.plusPromotionsPerMonth} každý měsíc v ceně, další za ${formatPrice(plans.prices.promotion)}`,
  },
  // public events of a group stay free without a limit
  {
    label: "Akce skupiny jen pro členy",
    free: `Na začátek ${plans.starterMembersOnlyEvents} zdarma, další s Plus`,
    plus: "Bez omezení",
  },
  {
    label: "Noví lidé denně v Najdi parťáka",
    free: `${plans.friendRequestsPerDay.free}`,
    plus: `${plans.friendRequestsPerDay.plus}`,
  },
  {
    label: "Cena",
    free: "Zdarma",
    plus: `${plusPriceLabel("plus", plans.prices)} nebo ${plusPriceLabel("plus_year", plans.prices)}`,
  },
]

/** The questions a plan raises, answered beside the table on desktop (review #567). */
const questionsOf = (
  plans: Plans,
  status: PremiumStatus | undefined,
): { question: string; answer: string }[] => [
  {
    question: "Co topování udělá?",
    answer: `${toppingFirstSentence(plans.toppingDays)}, nejdéle do svého začátku, se štítkem „Topováno“ a značkou na mapě. Topovat jde jen veřejnou akci.`,
  },
  {
    question: "Čím se liší promování od topování?",
    answer: `Topování dá akci nahoru v seznamu. Promování ji ukáže lidem, kterým sedí: mají její aktivitu v zájmech a bydlí do ${plans.promotionRadiusKm} km. Uvidí ji na úvodní stránce se štítkem „Promováno“ a jednou jim o ní dáme vědět (nejvýš ${plans.promotionAudienceCap} nejbližším). Hodí se hlavně akci, které chybí lidé.`,
  },
  {
    question: "Co dostanu zdarma na začátek?",
    answer: `Každý účet jednou: ${plans.starterToppings} topování, ${plans.starterPromotions} promování a ${membersOnlyEventsCount(plans.starterMembersOnlyEvents)}. Nepropadají a nedoplňují se. Když zrušíš akci, běžící topování se ti vrátí. Promování se ti vrátí, pokud o něm ještě nikdo nedostal upozornění. Založená akce jen pro členy se počítá, i když ji zrušíš.`,
  },
  {
    question: "Kdy se topování a promování z Plus doplní?",
    answer: [
      `Vždycky po měsíci ode dne, kdy ti Plus začalo: když ho koupíš 22. října, doplní se 22. listopadu. Když ten den v měsíci není, platí poslední den měsíce. Topování se doplní na ${plans.plusToppingsPerMonth}, promování na ${plans.plusPromotionsPerMonth}.`,
      status ? plusRefillSentence(status, plans) : null,
      "Nevyužitá z Plus se nepřevádějí, dokoupená a ta zdarma na začátek nepropadají.",
    ]
      .filter(Boolean)
      .join(" "),
  },
  {
    question: "Co když topovanou akci zruším?",
    answer:
      "Topování, které ještě běží, se ti vrátí. Promování se ti vrátí, jen když o něm ještě nikdo nedostal upozornění.",
  },
  {
    question: "Co když nemám Plus a skupina už akce jen pro členy má?",
    answer: `Zůstanou, jak jsou. Nové můžeš zakládat, dokud ti zbývají akce jen pro členy zdarma (na začátek ${plans.starterMembersOnlyEvents}), pak s Plus. Veřejné akce skupiny založíš vždycky i bez něj.`,
  },
  {
    question: "Co se stane, až Plus skončí?",
    answer:
      "Topování a promování, která zrovna běží, doběhnou. Dokoupená a ta zdarma na začátek ti zůstanou, nevyužitá z Plus propadnou.",
  },
  {
    question: "Obnoví se Plus sám?",
    answer:
      "Ne. Platí měsíc, nebo rok od zaplacení, jak si vybereš. Když ho prodloužíš dřív, nové období se přidá až za konec toho, které ti běží.",
  },
]

/**
 * /tarify (#354): Free and Plus side by side as one table, row by feature (Strava's „Free vs
 * Subscription“ table), the price in the last row and the action under it. Plus is paid for a
 * month or a year (#354, picked above the button) and never renews by itself; a topping can be
 * bought without it (PO 29. 11.). On desktop the
 * questions it raises sit beside the table, so the page has no empty half (DESIGN.md › Layout).
 */
export function PlansPage({ viewerId }: { viewerId: string | null }) {
  const plans = useQuery(plansQueryOptions())
  const status = useQuery({
    ...premiumStatusQueryOptions(viewerId ?? ""),
    enabled: viewerId !== null,
  })
  const plusUntil = status.data?.plan === "plus" ? status.data.plusValidUntil : null
  const [plusProduct, setPlusProduct] = useState<PlusProduct>("plus")

  return (
    <>
      <Seo title="HobbyHub Plus" />
      {/* PO 7. 12.: the title names the product, the pitch goes under it (Figma T-01) */}
      <PageBand
        title="HobbyHub Plus"
        description="Doplň lidi dřív, než musíš akci zrušit."
      />
      <div className={cn(PAGE_WITH_NAV, "gap-8")}>
        {plans.isPending ? (
          <div
            aria-busy
            aria-label="Načítám tarify"
            className="flex flex-col gap-3"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton
                key={index}
                className="h-10"
              />
            ))}
          </div>
        ) : plans.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Tarify se nepodařilo načíst</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{plans.error.message}</span>
              <Button
                variant="outline"
                size="lg"
                onClick={() => void plans.refetch()}
              >
                <RefreshCw aria-hidden />
                Zkusit znovu
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="grid items-start gap-12 lg:grid-cols-3">
            <div className="flex flex-col gap-8 lg:col-span-2">
              <table className="w-full border-collapse text-left text-body">
                <caption className="sr-only">Co obsahují tarify Free a Plus</caption>
                <thead>
                  <tr className="border-b border-border">
                    <th
                      scope="col"
                      className="py-3 pr-4 font-normal text-muted-foreground"
                    >
                      <span className="sr-only">Funkce</span>
                    </th>
                    <th
                      scope="col"
                      className="w-1/4 py-3 pr-4 type-card-heading"
                    >
                      Free
                    </th>
                    <th
                      scope="col"
                      className="w-1/4 py-3 type-card-heading"
                    >
                      Plus
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rowsOf(plans.data).map((row) => (
                    <tr
                      key={row.label}
                      className="border-b border-border align-top"
                    >
                      <th
                        scope="row"
                        className="py-3 pr-4 font-normal"
                      >
                        {row.label}
                      </th>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1">{row.free}</span>
                      </td>
                      <td className="py-3 font-semibold">
                        <span className="inline-flex items-center gap-1">{row.plus}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-col items-start gap-3">
                {plusUntil ? (
                  <p className="text-body">Plus máš do {formatPlanDay(plusUntil)}.</p>
                ) : null}
                <PlusPeriodToggle
                  value={plusProduct}
                  onChange={setPlusProduct}
                  saving={plusYearSavingLabel(plans.data.prices)}
                  yearPrice={formatPrice(plans.data.prices.plus_year)}
                />
                <div className="flex flex-wrap gap-3">
                  <Button
                    asChild
                    size="lg"
                  >
                    <Link
                      to={ROUTES.payment}
                      search={{ produkt: PRODUCT_SEARCH[plusProduct] }}
                    >
                      {plusUntil
                        ? `Prodloužit Plus o ${plusProduct === "plus_year" ? "rok" : "měsíc"}`
                        : plusProduct === "plus_year"
                          ? `Pořídit Plus na rok za ${formatPrice(plans.data.prices.plus_year)}`
                          : `Pořídit Plus za ${formatPrice(plans.data.prices.plus)}`}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                  >
                    <Link
                      to={ROUTES.payment}
                      search={{ produkt: PRODUCT_SEARCH.topping }}
                    >
                      Koupit 1 topování za {formatPrice(plans.data.prices.topping)}
                    </Link>
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                  {TEST_PAYMENT} Topování i promování použiješ v detailu své akce.
                </p>
              </div>
            </div>
            <section
              aria-labelledby="plans-questions"
              className="flex flex-col gap-4"
            >
              <h2
                id="plans-questions"
                className="type-card-heading"
              >
                Časté otázky
              </h2>
              <dl className="flex flex-col gap-4 text-body">
                {questionsOf(plans.data, status.data).map(({ question, answer }) => (
                  <div
                    key={question}
                    className="flex flex-col gap-1"
                  >
                    <dt className="font-semibold">{question}</dt>
                    <dd className="text-muted-foreground">{answer}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        )}
      </div>
    </>
  )
}
