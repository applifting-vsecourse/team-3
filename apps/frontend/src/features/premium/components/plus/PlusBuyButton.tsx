import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { PRODUCT_SEARCH, type PlusProduct } from "@/features/premium/lib/premiumCopy"

type PlusBuyButtonProps = {
  product: PlusProduct
  isPayInNewTab: boolean
  buyLabel: string
  onBuy: () => void
}

export function PlusBuyButton({ product, isPayInNewTab, buyLabel, onBuy }: PlusBuyButtonProps) {
  return isPayInNewTab ? (
    <Button
      asChild
      size="lg"
      className="h-11"
    >
      {/* a plain link opened by the click itself; the address carries only the product */}
      <Link
        to={ROUTES.payment}
        search={{ produkt: PRODUCT_SEARCH[product] }}
        onClick={onBuy}
        target="_blank"
        rel="noopener"
      >
        {buyLabel}
        <span className="sr-only"> (otevře se v novém panelu)</span>
      </Link>
    </Button>
  ) : (
    <Button
      size="lg"
      className="h-11"
      onClick={onBuy}
    >
      {buyLabel}
    </Button>
  )
}
