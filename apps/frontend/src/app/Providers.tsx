import { useEffect } from "react"
import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"

import { router } from "@/app/router"
import { queryClient } from "@/config/react-query"
import { watchViewer } from "@/lib/viewerChange"

export function Providers() {
  // another person's session, found out any way, drops the previous one's lists (QA-A294)
  useEffect(() => watchViewer(queryClient), [])
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
