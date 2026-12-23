import AdminScreen from './pages/AdminScreen.tsx'

// 웹(PC/Vercel) 전용 어드민. @toss/tds-mobile은 앱인토스 WebView 밖에서 로드되면 예외를 던지므로
// 어드민 경로에서는 TDS 프로바이더와 App(미니앱 화면)을 불러오지 않는다.
export default function AdminRoot() {
  return <AdminScreen />
}
