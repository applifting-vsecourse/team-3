import { StrictMode } from "react"
import ReactDOM from "react-dom/client"

import { Providers } from "@/app/Providers"

const rootElement = document.getElementById("root")!

// once, also when HMR runs this again; the static band inside (QA-A037) is replaced on the first render
if (!rootElement.hasAttribute("data-app")) {
  rootElement.setAttribute("data-app", "")
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <Providers />
    </StrictMode>,
  )
}
