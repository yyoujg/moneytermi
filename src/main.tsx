import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startMonitoring } from './lib/monitoring'
import './index.css'

startMonitoring()

const root = createRoot(document.getElementById('root')!)

// @toss/tds-mobile은 앱인토스 WebView 밖(예: Vercel 웹 어드민)에서 import되면 예외를 던진다.
// /admin에서는 TDS를 전혀 불러오지 않도록 진입점을 나눠 동적으로 가져온다.
const isAdminRoute =
  window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/')

if (isAdminRoute) {
  void import('./AdminRoot.tsx').then(({ default: AdminRoot }) => {
    root.render(
      <StrictMode>
        <AdminRoot />
      </StrictMode>,
    )
  })
} else {
  void import('./TdsRoot.tsx').then(({ default: TdsRoot }) => {
    root.render(
      <StrictMode>
        <TdsRoot />
      </StrictMode>,
    )
  })
}
