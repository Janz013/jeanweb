import { Pearls, Sea, SolidWaves } from '../sea/SeaParts'
import SeaDecor from '../sea/SeaDecor'

const PEARLS = [[1.5, 20, 26, 4, 14], [8, 11, 21, 12, -12], [29, 13, 28, 20, 14], [52, 16, 30, 8, -16], [73, 11, 24, 15, 14], [90, 14, 23, 2, -12], [97, 22, 29, 18, -14]]

/** Behind the pages other than the home page: slow pearls, and a turtle and starfish in the margins of wide screens. */
export function PageBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10">
      <Sea className="inset-0 opacity-80">
        <Pearls items={PEARLS} />
      </Sea>
      <SeaDecor scene="margins" />
    </div>
  )
}

/** The end of those pages: a little reef and waves that run in behind the footer's rounded corners. */
export function Seabed() {
  return (
    <div className="pointer-events-none relative -mb-9 h-36 sm:-mb-16 sm:h-56">
      <SeaDecor scene="seabed" />
      <Sea className="inset-0">
        <SolidWaves />
      </Sea>
    </div>
  )
}
