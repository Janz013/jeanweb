import { imageUrl } from '../../lib/format'
import Scenery from './Scenery'

/** An uploaded photo, or the illustrated scenery when there is none. */
export default function Photo({ src, alt, width = 800, variant = 0, className = '' }) {
  if (!src) return <Scenery variant={variant} className={className} label={alt} />
  return <img src={imageUrl(src, width)} alt={alt} loading="lazy" decoding="async" className={`object-cover ${className}`} />
}
