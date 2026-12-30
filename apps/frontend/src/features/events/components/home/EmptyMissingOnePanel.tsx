import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { cn } from "@/lib/utils"

import { MissingOnePanelButton } from "./MissingOnePanelButton"
import { MISSING_ONE_PANEL } from "./missingOnePanelClass"
import { MissingOnePanelLabel } from "./MissingOnePanelLabel"

type EmptyPanelProps = {
  /** Events elsewhere on the page, just none missing people; else nothing upcoming at all. */
  hasOtherEvents: boolean
  /**
   * Nothing near can be joined, which is not the same as nothing near (full events, one's own;
   * review #321): the panel then says the former.
   */
  isNothingToJoin?: boolean
  /** All of Czechia, no locality: „V Česku“, there is no okolí to speak of (QA-A224). */
  isWholeCountry?: boolean
  isSignedIn: boolean
  /** /akce of the page's locality. */
  eventsSearch: Record<string, string | undefined>
}

/**
 * The panel without an event (Figma A-01 · Panel „Teď chybí jeden“ – bez akce): it never
 * disappears, or the band's top would fall apart. Nobody missing anywhere → the events with
 * free places; nothing upcoming → be the first (visitor: sign up, signed in: create one).
 */
export function EmptyMissingOnePanel({
  hasOtherEvents,
  isNothingToJoin = false,
  isWholeCountry = false,
  isSignedIn,
  eventsSearch,
}: EmptyPanelProps) {
  const where = isWholeCountry ? "V Česku" : "V okolí"
  return (
    <div className={cn(MISSING_ONE_PANEL, "gap-2 px-6 pt-5.5 pb-6")}>
      {hasOtherEvents ? (
        <>
          <MissingOnePanelLabel>Teď nikde nikdo nechybí</MissingOnePanelLabel>
          <h2 className="type-feature">Všechny party jsou kompletní</h2>
          <p className="text-body">
            {/* signed in, the page leaves out events one already goes to: those may still miss
                people (review #263) */}
            {isSignedIn
              ? "Akce v okolí, kam se můžeš přidat, mají svoje minimum."
              : "Všechny akce v okolí mají svoje minimum."}{" "}
            Mrkni, kde jsou ještě volná místa.
          </p>
          <MissingOnePanelButton>
            <Link
              to={ROUTES.events}
              search={{ ...eventsSearch, obsazenost: "volna" }}
            >
              Akce s volnými místy
            </Link>
          </MissingOnePanelButton>
        </>
      ) : (
        <>
          <MissingOnePanelLabel>
            {isNothingToJoin ? `${where} teď není kam se přidat` : `${where} teď nic není`}
          </MissingOnePanelLabel>
          <h2 className="type-feature">Buď první</h2>
          <p className="text-body">
            {isNothingToJoin
              ? `${where} teď není akce, kam se dá přidat. Založ vlastní a dej o ní vědět – lidi se přidají.`
              : `${where} teď žádná akce není. Založ ji a dej o ní vědět – lidi se přidají.`}
          </p>
          <MissingOnePanelButton>
            {isSignedIn ? (
              <Link to={ROUTES.newEvent}>Založit akci</Link>
            ) : (
              <Link to={ROUTES.signup}>Zaregistrovat se</Link>
            )}
          </MissingOnePanelButton>
        </>
      )}
    </div>
  )
}
