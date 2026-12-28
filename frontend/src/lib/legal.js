import { AGENCY_NAME } from './brand'

/**
 * Privacy Policy and Terms of Booking.
 *
 * The admin can write their own text in Settings → Legal. Until they do, the drafts below are shown,
 * filled in with the business details from Settings. The drafts describe how this website actually
 * works; they should still be read by a Philippine lawyer before going live.
 *
 * Text format (kept simple so non-technical staff can edit it):
 *   ## Heading
 *   - bullet point
 *   A blank line starts a new paragraph.
 */

export const DEFAULT_RETENTION_YEARS = 5

function details(settings) {
  const company = settings?.company ?? {}
  const legal = settings?.legal ?? {}
  const name = legal.businessName || company.name || AGENCY_NAME
  const email = legal.privacyEmail || company.email || 'our email address shown on the Contact page'
  // The saved address often already includes the city and country: add them only when missing.
  const base = company.address?.trim() ?? ''
  const extra = [company.city, company.country].filter((part) => part && !base.toLowerCase().includes(part.toLowerCase()))
  const address = [base, ...extra].filter(Boolean).join(', ') || 'Puerto Princesa City, Palawan, Philippines'
  const years = Number(legal.retentionYears) || DEFAULT_RETENTION_YEARS
  return { name, email, address, years }
}

export function defaultPrivacyPolicy(settings) {
  const { name, email, address, years } = details(settings)
  return `${name} ("we", "us") respects your privacy. This policy explains what personal information we collect when you use this website, why we collect it, and your rights under the Data Privacy Act of 2012 (Republic Act No. 10173).

## Who we are
${name}, ${address}. For any question about your personal information, or to use your rights, email ${email}.

## What we collect
- When you reserve a tour: the lead traveler's name, email address and mobile number, the hotel or place where we should meet you, and any special requests you write.
- When you tell us you have paid: the payment reference, amount and note you enter.
- When you send a message through the Contact page: your name, email, phone number (if given) and your message.
- Basic technical information needed to run and protect the website, such as your IP address, kept for a short time in our security logs.

We do not ask for passport numbers or payment card details, and no payment is made on this website.

## Why we use it
- To arrange your tour: confirm your reservation, pick you up, and contact you about changes, weather or safety.
- To send you emails about your reservation: confirmation, reminders, payment and cancellation updates.
- To record payments you make to us, and keep the business and tax records the law requires.
- To answer your messages.
- To protect the website from spam and abuse.

We use your information because you asked us to arrange a tour (a contract), because the law requires certain records, and for our legitimate interest in running a safe service. We do not sell your information and we do not send you marketing emails.

## Who we share it with
- Our staff, tour guides and drivers, only what they need for your tour (for example your name, number of travelers and pick-up location).
- A partner travel agency, if your group is moved to one of our sister agencies for a departure. We tell you when this happens.
- Service providers that run this website for us: our web hosting, our email service (Google Gmail) and our photo storage (Cloudinary). They only process the information to provide their service to us.
- Government authorities, when the law requires it.

## How long we keep it
We keep reservation details for ${years} year${years === 1 ? '' : 's'} after your tour, and messages for ${years} year${years === 1 ? '' : 's'} after you send them. After that, your name, contact details and notes are erased automatically. We keep only the amounts and dates of payments, without your name, for our accounts.

## How we protect it
Your reservation can only be opened with your reference number and the private link we email you. Only our staff can sign in to the system. The website uses an encrypted (HTTPS) connection, and staff passwords are stored encrypted.

## Your rights
Under the Data Privacy Act you have the right to be informed, to access your information, to object, to have it corrected, to have it erased or blocked, to data portability, and to claim damages. To use any of these rights, email ${email} from the email address you used to book. We will reply within 15 working days. We cannot erase details of a reservation that is still active (for example a tour that has not happened yet) until it is finished or cancelled.

If you believe we have mishandled your information, you can complain to the National Privacy Commission (privacy.gov.ph).

## Changes to this policy
If we change this policy, we will update it on this page and change the date at the top.`
}

export function defaultTerms(settings) {
  const { name, email } = details(settings)
  return `These Terms of Booking apply to every reservation made on this website with ${name} ("we", "us"). By sending a reservation you confirm that you have read and agree to them, and to our cancellation and refund policy.

## Reservations
- Sending a reservation is a request. It is only confirmed when we email you a confirmation.
- The person who makes the reservation (the lead traveler) must be at least 18 years old and agrees to these terms for everyone in the group.
- Please check your dates, number of travelers and contact details. Tell us as soon as possible if anything changes.

## Prices and payment
- Prices are in Philippine pesos (PHP) per person, as shown on the tour page when you reserve. Prices shown in other currencies are estimates only.
- No payment is taken on this website. You pay us directly by the methods shown on your reservation page (for example Wise, GCash, bank transfer or cash).
- Every reservation needs a 50% deposit. Once we accept your reservation, we ask you to pay the deposit; your reservation is confirmed when we receive it. If the deposit is not received, we may cancel the reservation.
- The remaining 50% is paid in person on the tour day, before the tour or transfer starts.
- If you cancel, the deposit is refunded under the cancellation rules below.

## Cancellations and changes by you
- You can cancel online from your reservation page until the cutoff shown on the tour page. After that, you can send us a cancellation request, which we review.
- Refunds follow the cancellation and refund policy shown on the tour page and on our About page.
- If you do not arrive at the pick-up time and place, the tour is treated as a no-show and is not refunded.

## Changes and cancellations by us
- Tours depend on weather, sea conditions, park permits and government advisories. If we cancel a tour for safety or because of these, we offer another date or a refund of what you paid to us for that tour.
- We may change the itinerary, pick-up time or boat on the day if needed for safety.
- If a departure has more travelers than we can take, we may arrange for you to join the same tour with one of our partner agencies at no extra cost. We tell you before the tour.

## Your responsibilities
- Be at the agreed pick-up location on time, and bring any ID, permits or items listed on the tour page.
- Tell us about any health condition, pregnancy, disability or dietary need that may affect your participation.
- Follow the instructions of our guides, boat crew and park rangers, and the rules of the places you visit.
- You are responsible for your own personal belongings. We recommend that you have travel insurance.

## Our responsibility
We arrange each tour with care. We are not responsible for losses caused by events outside our control (such as weather, natural disasters, government orders or accidents caused by others), or by you not following safety instructions. Nothing in these terms limits any right you have under Philippine law, including the Consumer Act and the Internet Transactions Act.

## Photos and reviews
If you send us a review, you allow us to show it on this website with the name you gave. You can ask us to remove it at any time.

## Questions and complaints
Email ${email}. We will do our best to resolve any concern quickly. These terms are governed by the laws of the Philippines.`
}

/** Split the simple text format into blocks for display: headings, paragraphs and bullet lists. */
export function parseLegalText(text) {
  const blocks = []
  let list = null
  let para = []
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') })
    para = []
  }
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('- ') || line.startsWith('* ')) {
      flushPara()
      if (!list) {
        list = { type: 'ul', items: [] }
        blocks.push(list)
      }
      list.items.push(line.slice(2).trim())
      continue
    }
    list = null
    if (!line) {
      flushPara()
    } else if (line.startsWith('## ') || line.startsWith('# ')) {
      flushPara()
      blocks.push({ type: 'h', text: line.replace(/^#+\s*/, '') })
    } else {
      para.push(line)
    }
  }
  flushPara()
  return blocks
}

/** Heading text → an id for the in-page links. */
export const headingId = (text) => 'sec-' + text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
