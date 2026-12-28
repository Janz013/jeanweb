import { Sea } from './SeaParts'
import { Coral, Fish, PalmLeaf, SandDollar, Shell, Starfish, Turtle } from './SeaLife'

/** One drawing: `move` is how it moves (see "Sea life" in index.css), `turn` tilts it, `className` places and sizes it. */
function Item({ move = 'sea-bob', turn = 0, delay = 0, className, children }) {
  return (
    <span className={`absolute block ${className}`} style={turn ? { rotate: `${turn}deg` } : undefined}>
      <span className={`block ${move}`} style={{ animationDelay: `-${delay}s` }}>{children}</span>
    </span>
  )
}

/** A few fish that cross from one side to the other. `className` sets the height they swim at. */
function School({ className = '' }) {
  return (
    <span className={`sea-school absolute left-0 flex items-center gap-3 ${className}`}>
      <span className="sea-bob w-6 sm:w-8"><Fish body="#ffbe98" fin="#f79c76" stripe="#fff3ea" /></span>
      <span className="sea-bob w-8 sm:w-12" style={{ animationDelay: '-2s' }}><Fish /></span>
      <span className="sea-bob mb-3 w-5 sm:w-7" style={{ animationDelay: '-3.5s' }}><Fish body="#f98f7f" fin="#ee6f6c" /></span>
    </span>
  )
}

function Reef({ side, className = '' }) {
  const right = side === 'right'
  return (
    <span className={`absolute flex items-end ${right ? 'right-2 flex-row-reverse sm:right-8' : 'left-2 sm:left-8'} ${className}`}>
      <span className="sea-coral w-10 sm:w-20"><Coral /></span>
      <span className="sea-coral -mx-1 w-7 sm:-mx-2 sm:w-14" style={{ animationDelay: '-3s' }}><Coral color="#f98f7f" light="#ffe3d6" /></span>
    </span>
  )
}

// Placed in the corners, margins and gaps of each section, away from its text. Phones get fewer and smaller ones.
const SCENES = {
  hero: (
    <>
      <Item move="sea-sway" className="-right-6 -top-8 w-32 -scale-x-100 opacity-80 sm:w-56 lg:w-80"><PalmLeaf /></Item>
      <Item move="sea-sway" delay={3} className="-right-16 top-10 hidden w-60 -scale-x-100 opacity-60 lg:block"><PalmLeaf color="#8fc7ad" dark="#6fae93" /></Item>
      <Item turn={-14} className="bottom-24 left-[46%] hidden w-16 lg:block xl:w-20"><Starfish /></Item>
      <Item turn={18} delay={2} className="bottom-20 right-3 w-10 sm:bottom-28 sm:right-8 sm:w-16"><Starfish color="peach" /></Item>
      <Item turn={-12} delay={4} className="bottom-16 left-3 w-10 sm:bottom-20 sm:left-[24%] sm:w-14"><Shell /></Item>
    </>
  ),
  tours: (
    <>
      <Item turn={16} className="right-[26%] top-14 hidden w-16 lg:block"><Shell /></Item>
      <Item turn={-20} delay={2} className="right-[18%] top-24 hidden w-10 lg:block"><Starfish color="peach" /></Item>
      <Item turn={12} delay={1} className="bottom-1 right-4 w-8 sm:bottom-4 sm:right-[12%] sm:w-12"><Starfish color="pink" /></Item>
      <Item delay={3} className="bottom-3 left-[8%] hidden w-11 sm:block"><SandDollar /></Item>
    </>
  ),
  destinations: (
    <>
      <Item move="sea-swim" turn={62} className="right-[30%] top-24 hidden w-24 lg:block"><Turtle /></Item>
      <Item turn={-16} delay={2} className="right-4 top-14 w-9 sm:hidden"><Starfish /></Item>
      <Reef side="left" className="bottom-4 sm:bottom-8" />
      <Reef side="right" className="bottom-4 sm:bottom-8" />
    </>
  ),
  why: (
    <>
      <Item turn={-16} className="left-[8%] top-16 hidden w-24 xl:block"><Starfish /></Item>
      <Item turn={24} delay={3} className="left-[17%] top-32 hidden w-10 xl:block"><Starfish color="peach" /></Item>
      <Item turn={12} delay={2} className="right-[9%] top-16 hidden w-24 xl:block"><Shell /></Item>
    </>
  ),
  steps: (
    <>
      <Item move="sea-swim" turn={48} className="left-[7%] top-28 hidden w-28 xl:block"><Turtle /></Item>
      <Item turn={-10} delay={2} className="right-[8%] top-32 hidden w-20 xl:block"><SandDollar /></Item>
      <Item turn={20} delay={4} className="right-[16%] top-48 hidden w-11 xl:block"><Starfish color="pink" /></Item>
      <School className="bottom-11 sm:bottom-20" />
    </>
  ),
  reviews: (
    <>
      <Item turn={14} className="left-[9%] top-14 hidden w-20 xl:block"><Shell /></Item>
      <Item turn={-18} delay={3} className="right-[9%] top-14 hidden w-20 xl:block"><Starfish color="pink" /></Item>
      <Item turn={10} delay={1} className="right-[17%] top-28 hidden w-10 xl:block"><SandDollar /></Item>
    </>
  ),
  // Page banners: beside the short label on phones; from tablets up, in the empty corners left by the round photo.
  banner0: (
    <>
      <Item turn={-14} className="right-5 top-4 w-11 md:hidden"><Starfish /></Item>
      <Item turn={-14} className="bottom-14 left-[52%] hidden w-14 md:block lg:w-16"><Starfish /></Item>
      <Item turn={14} delay={3} className="left-[53%] top-4 hidden w-9 md:block lg:w-11"><Shell /></Item>
    </>
  ),
  banner1: (
    <>
      <Item turn={12} className="right-5 top-4 w-11 md:hidden"><Shell /></Item>
      <Item turn={-10} className="bottom-14 left-[52%] hidden w-14 md:block lg:w-16"><Shell /></Item>
      <Item turn={18} delay={3} className="left-[53%] top-4 hidden w-9 md:block lg:w-11"><Starfish color="pink" /></Item>
    </>
  ),
  banner2: (
    <>
      <Item turn={16} className="right-5 top-4 w-11 md:hidden"><Starfish color="peach" /></Item>
      <Item turn={12} className="bottom-14 left-[52%] hidden w-14 md:block lg:w-16"><SandDollar /></Item>
      <Item turn={-18} delay={3} className="left-[53%] top-4 hidden w-9 md:block lg:w-11"><Starfish /></Item>
    </>
  ),
  seabed: (
    <>
      <School className="top-3 sm:top-8" />
      <Reef side="left" className="bottom-14 sm:bottom-24" />
      <Reef side="right" className="bottom-14 sm:bottom-24" />
      <Item turn={-16} className="bottom-16 left-[34%] w-8 sm:bottom-28 sm:left-[24%] sm:w-14"><Starfish /></Item>
      <Item turn={10} delay={2} className="bottom-16 right-[32%] w-8 sm:bottom-28 sm:right-[26%] sm:w-14"><Shell /></Item>
    </>
  ),
  // Only where the margins beside the page are wide enough.
  margins: (
    <>
      <Item move="sea-swim" turn={24} className="left-4 top-[46%] hidden w-20 opacity-80 min-[1500px]:block"><Turtle /></Item>
      <Item turn={-14} delay={3} className="right-6 top-[38%] hidden w-16 opacity-80 min-[1500px]:block"><Starfish color="pink" /></Item>
      <Item turn={12} delay={1} className="right-10 top-[66%] hidden w-11 opacity-80 min-[1500px]:block"><SandDollar /></Item>
    </>
  ),
  panel: (
    <>
      <Item turn={-18} className="-left-2 -top-2 w-10 max-[359px]:hidden sm:max-md:hidden md:left-5 md:top-6 md:w-12 xl:left-6 xl:top-6 xl:w-24"><Starfish color="peach" /></Item>
      <Item turn={16} delay={2} className="-right-2 -top-1 w-10 max-[359px]:hidden sm:max-md:hidden md:right-5 md:top-6 md:w-12 xl:right-8 xl:top-6 xl:w-24"><Shell /></Item>
      <School className="bottom-0 sm:bottom-1" />
    </>
  ),
}

/** The drawings that decorate one part of a page. */
export default function SeaDecor({ scene }) {
  return <Sea className="inset-0">{SCENES[scene]}</Sea>
}
