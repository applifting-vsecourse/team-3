import { type CheckState } from "@/lib/catalog/activitySelection"

export const checkedOf = (state: CheckState) =>
  state === "on" ? true : state === "mixed" ? "indeterminate" : false
