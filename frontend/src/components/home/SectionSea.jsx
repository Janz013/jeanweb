import { Glows, Pearls, Sea } from '../sea/SeaParts'

// Two arrangements, so neighbouring sections do not move alike.
const LOOKS = [
  {
    glows: [
      { top: '10%', left: '-14%', size: '34rem', color: 'rgba(255, 148, 184, 0.42)', duration: '18s', delay: '-4s' },
      { top: '30%', left: '72%', size: '36rem', color: 'rgba(255, 196, 160, 0.42)', duration: '23s', delay: '-11s' },
    ],
    pearls: [[2, 24, 19, 4, 20], [9, 12, 14, 10, -14], [27, 14, 18, 1, 18], [48, 18, 22, 14, -20], [68, 12, 16, 7, 16], [84, 15, 17, 12, -18], [94, 28, 21, 3, -22]],
  },
  {
    glows: [
      { top: '0%', left: '66%', size: '36rem', color: 'rgba(250, 92, 146, 0.26)', duration: '20s', delay: '-9s' },
      { top: '35%', left: '-10%', size: '32rem', color: 'rgba(255, 196, 160, 0.45)', duration: '25s', delay: '-2s' },
    ],
    pearls: [[4, 16, 16, 8, 18], [15, 26, 22, 2, -20], [36, 12, 15, 11, 16], [58, 20, 20, 5, 22], [77, 13, 14, 9, -16], [90, 22, 19, 15, -20], [97, 12, 17, 1, -14]],
  },
]

/** Glows and pearls behind a home page section, faded out at its top and bottom so sections meet cleanly. */
export default function SectionSea({ look = 0 }) {
  const { glows, pearls } = LOOKS[look % LOOKS.length]
  return (
    <Sea className="sea-faded inset-0">
      <Glows items={glows} />
      <Pearls items={pearls} />
    </Sea>
  )
}
