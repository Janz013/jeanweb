import { Glows, Pearls, Sea, Waves } from '../sea/SeaParts'

const GLOWS = [
  { top: '-30%', left: '-12%', size: '44rem', color: 'rgba(255, 148, 184, 0.6)', duration: '17s', delay: '0s' },
  { top: '-15%', left: '38%', size: '38rem', color: 'rgba(255, 196, 160, 0.55)', duration: '21s', delay: '-8s' },
  { top: '15%', left: '68%', size: '42rem', color: 'rgba(250, 92, 146, 0.34)', duration: '25s', delay: '-14s' },
]

const PEARLS = [
  [4, 26, 17, 3, 22],
  [12, 12, 13, 9, -16],
  [21, 18, 21, 15, 26],
  [30, 10, 15, 5, -18],
  [38, 30, 24, 19, 24],
  [46, 14, 16, 11, -22],
  [53, 22, 19, 2, 20],
  [60, 11, 14, 8, -14],
  [70, 16, 20, 13, 24],
  [79, 28, 23, 6, -26],
  [88, 13, 15, 12, 18],
  [95, 20, 18, 16, -20],
]

/** The moving background behind the home hero. */
export default function HeroSea() {
  return (
    <Sea className="inset-0">
      <Glows items={GLOWS} />
      <Pearls items={PEARLS} />
      <Waves />
    </Sea>
  )
}
