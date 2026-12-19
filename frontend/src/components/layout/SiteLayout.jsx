import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'
import AmbientBackground from './AmbientBackground'
import ChatButton from './ChatButton'
import { hasPhotoTop } from '../../lib/navigation'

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
  // On pages that open with a photo banner, the content slides up under the see-through top bar.
  const photoTop = hasPhotoTop(useLocation().pathname)
  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <AmbientBackground />
      <ScrollManager />
      <Navbar photoTop={photoTop} />
      <main id="main" className={`flex-1 ${photoTop ? '-mt-16 [--bar:4rem] lg:-mt-20 lg:[--bar:5rem]' : ''}`}>
        <Outlet />
      </main>
      <Footer />
      <ChatButton />
    </div>
  )
}
