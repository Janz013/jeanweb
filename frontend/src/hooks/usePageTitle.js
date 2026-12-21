import { useEffect } from 'react'

const SITE = 'On-It Palawan Travel and Tours'

export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : `${SITE} | Puerto Princesa Tours`
  }, [title])
}
