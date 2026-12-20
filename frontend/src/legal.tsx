import { Link } from 'react-router-dom';

export const legalPages = {
  '/privacy': { title: 'Privacy Policy', sections: [
    ['About this prototype', 'Giftfold is a hackathon campus gift-exchange prototype for adults aged 18 and over. Use only information you are comfortable sharing with this project.'],
    ['Information used', 'The service processes account and campus details, age, wishlists, interests, budget, swipes, matches, chat messages, meetup locations and times, confirmations, check-ins, swap results, reputation, blocks and reports to provide the exchange experience. Wishlist and profile information is shown to potential matches; chats and meetup details are available to participants.'],
    ['Location and camera', 'Device location is requested when you choose to check in. The server checks proximity to the meetup; raw check-in coordinates are not stored. The chosen meetup pin is stored and shared with your partner. Camera access supports QR scanning and the optional private selfie feature. Profile selfies are visible only to you and can be deleted through the selfie screen. Meetup keepsake photos use private storage and are visible to you and your meetup partner. Each participant can replace or delete their own keepsake from meetup check-in.'],
    ['Service providers and storage', 'The prototype uses AWS services for authentication, storage, maps, place search and OpenRouter for AI suggestions. Search queries are processed for place lookup, and behavioral answers, hobbies and wishlist text are sent through OpenRouter to its model providers for suggestions. Answers and hobbies remain private; public tags appear on cards. Authentication uses browser session storage managed by the authentication library. Data remains in project storage until removed; this prototype does not promise a fixed deletion schedule.'],
    ['Your choices', 'You can edit your wishlist, delete your private selfie, block or report a partner, and stop using the service. Avoid sharing sensitive information in chat. This prototype currently has no self-service account deletion or data export interface.']
  ] },
  '/terms': { title: 'Terms and Conditions', sections: [
    ['Participation', 'Use Giftfold only if you are at least 18 and eligible for the campus exchange. Provide accurate information and use your own account. Continued use is subject to these prototype participation rules.'],
    ['Acceptable use', 'Treat participants respectfully. Do not harass, pressure, impersonate, scam, or share illegal content or unsafe gifts. Use blocking and reporting when needed.'],
    ['Meetups and gifts', 'Both participants must confirm the current location and time to lock a meetup. Changes before locking require fresh confirmation. Rejection cancels and resets the pending meetup. Agree on suitable gifts and meet in a well-lit public place. You are responsible for your own participation and belongings.'],
    ['Prototype availability', 'Features, AI suggestions and reputation outcomes can be incomplete or incorrect. Availability is not guaranteed. Do not rely on the prototype for emergencies, identity verification, or guaranteed exchanges.']
  ] },
  '/disclaimer': { title: 'Disclaimer', sections: [
    ['Hackathon demonstration', 'Giftfold is an experimental project demonstrating a campus gift-exchange idea. It is not an official campus service or a guarantee of participant identity, safety, gift quality, or successful exchange.'],
    ['Safety', 'A check-in, QR scan, selfie or reputation score does not establish trustworthiness. Meet in public, tell someone your plans, and leave if you feel uncomfortable. Contact local emergency services if there is immediate danger.'],
    ['Suggestions and outcomes', 'AI-generated ideas may be inaccurate or unsuitable. Review gift suggestions, map locations and meetup times yourself. Automated swap outcomes and reputation changes are prototype signals and may contain errors.']
  ] }
};

export function LegalPage({ path }: { path: keyof typeof legalPages }) {
  const page = legalPages[path];
  return <article className="content-card frost-form"><Link to="/">Back to Giftfold</Link>
    <h1>{page.title}</h1><p className="muted">Last updated: 19 December 2026</p>
    {page.sections.map(([title, body]) => <section key={title}><h2>{title}</h2><p>{body}</p></section>)}
  </article>;
}
