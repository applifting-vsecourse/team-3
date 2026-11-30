-- „Najdi parťáka“ visible by default (PO 29. 11.), for new accounts only.
ALTER TABLE "user" ALTER COLUMN "partnerDiscoverable" SET DEFAULT true;

-- Existing accounts keep their value. From #472 (28. 11.) the default was false and no choice
-- was recorded anywhere: no timestamp, no audit row, the onboarding didn't ask, and partner_skip
-- rows disappear with „Vrátit“ and don't require being visible on the API. So a false can't be
-- told apart: „never chose“ or „turned it off“. Switching it on could re-expose someone who
-- hid; leaving it off costs only a smaller deck until they press „Ukázat mě“. Demo accounts
-- are visible from the seed, not from here.
