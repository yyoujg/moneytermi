import React from 'react'
import { TDSMobileAITProvider } from '@toss/tds-mobile-ait'
import { ColorSchemeArea } from '@toss/tds-mobile'
import App from './App.tsx'

// 앱인토스 미니앱은 라이트 모드만 지원한다(체크리스트 '미니앱 테마는 라이트 모드'). OS가 다크여도 TDS를 라이트로 고정
const TdsLightArea = ({ children }: { children: React.ReactNode }) => (
  <TDSMobileAITProvider>
    <ColorSchemeArea theme="light">{children}</ColorSchemeArea>
  </TDSMobileAITProvider>
)

export default function TdsRoot() {
  return (
    <TdsLightArea>
      <App />
    </TdsLightArea>
  )
}
