import { useEffect } from 'react'
import { useSettings } from '../context/settings'
import { brandName } from '../lib/brand'

export default function usePageTitle(title) {
  const site = brandName(useSettings().settings)
  useEffect(() => {
    document.title = title ? `${title} | ${site}` : `${site} | Palawan Tours`
  }, [title, site])
}
