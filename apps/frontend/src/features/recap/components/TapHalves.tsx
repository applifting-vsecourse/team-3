/**
 * The halves of the card to tap, a finger's shortcut: a keyboard and a screen reader have the
 * arrows and the buttons on top.
 */
export function TapHalves({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  return (
    <div
      aria-hidden
      className="absolute inset-0 z-5 flex"
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={onBack}
        className="w-1/3"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={onNext}
        className="flex-1"
      />
    </div>
  )
}
