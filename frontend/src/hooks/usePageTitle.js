import { AGENCY_NAME } from '../lib/brand'
import { useEffect } from 'react'

const SITE = AGENCY_NAME

export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : `${SITE} | Palawan Day Tours and Van Transfers`
  }, [title])
}
