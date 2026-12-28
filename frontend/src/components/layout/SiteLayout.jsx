import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'
import AmbientBackground from './AmbientBackground'
import ChatButton from './ChatButton'
import { PageBackdrop, Seabed } from './PageSea'

/** Scroll to the top on page change, or to #anchor when the URL has one. */
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el) {
        el.scrollIntoView()
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export default function SiteLayout() {
  // The home page has its own, livelier sea.
  const home = useLocation().pathname === '/'
  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <AmbientBackground />
      {!home && <PageBackdrop />}
      <ScrollManager />
      <Navbar />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      {!home && <Seabed />}
      <Footer />
      <ChatButton />
    </div>
  )
}
