/** How much the API left out of a list: past its limit (PROFILE_OVERVIEW_TAKE), none are loaded. */
export function RatingListMore({ shown, total }: { shown: number; total: number }) {
  return shown && total > shown ? (
    <p className="text-sm text-muted-foreground">
      Zobrazeno {shown} z {total}
    </p>
  ) : null
}
