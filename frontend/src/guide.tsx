import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, HeartHandshake, MapPin, ScanLine } from 'lucide-react';
import type { Card } from '../../backend/src/contracts';
import { SwipeCard } from './deck';

const practice: Card = {
  sharedInterests: [], userId: 'practice', repScore: 100, verifiedSwapper: false, vibeTags: ['bookish', 'cozy'],
  wishlist: [
    { name: 'A paperback mystery', category: 'BOOKS' },
    { name: 'A tin of masala chai', category: 'SNACKS' },
    { name: 'A pocket notebook', category: 'STATIONERY' },
  ],
};

export function GiftfoldGuide({ onComplete, finishLabel }: { onComplete: () => void; finishLabel: string }) {
  const [step, setStep] = useState(0);
  const headings = ['Swipe left to pass', 'Swipe right to like', 'Connect after a mutual like', 'Agree on a public meetup', 'Verify the exchange'];
  const stepContent = [
    { icon: HeartHandshake, copy: 'When both of you like each other’s wishlist, Giftfold opens a private DM. Say hi, use the icebreaker, and work out what you’ll each bring.' },
    { icon: CalendarDays, copy: 'In chat, propose a date, time, and a shared public spot such as BIT Canteen or Nescafé. Your partner can counter-propose or review the details and lock the plan.' },
    { icon: ScanLine, copy: 'When you arrive, tap I’m Here. Show your meetup QR and scan your partner’s code to verify that you exchanged gifts.' },
  ];
  const info = stepContent[step - 2];
  const StepIcon = info?.icon;
  function advance() {
    if (step === headings.length - 1) onComplete();
    else setStep(current => current + 1);
  }

  return <section className="guide-view" aria-label="How Giftfold works">
    <div className="guide-copy">
      <span className="campus-mark"><MapPin size={15} /> BIT Patna</span>
      <p className="guide-count">Step {step + 1} of {headings.length}</p>
      <h1 aria-live="polite">{headings[step]}</h1>
      {step < 2 ? <p>{step === 0
        ? 'Drag this practice wishlist left if you’d rather see another. Pass and the left arrow key do the same thing.'
        : 'Drag right when the wishlist catches your interest. You can also tap Like or press the right arrow key.'}</p>
        : <p>{info.copy}</p>}
      <div className="guide-actions">
        {step > 0 && <button className="button secondary" onClick={() => setStep(current => current - 1)}><ArrowLeft size={17} /> Back</button>}
        {step >= 2 && <button className="button primary" onClick={advance}>{step === headings.length - 1 ? finishLabel : 'Next'} <ArrowRight size={17} /></button>}
        <button className="text-button" onClick={onComplete}>Skip guide</button>
      </div>
    </div>
    {step < 2 ? <div className="deck-interactions">
      <SwipeCard key={step} card={practice} budget="Practice card" focusOnMount={step === 1} onChoose={async direction => {
        if (direction !== (step === 0 ? 'LEFT' : 'RIGHT')) throw new Error(step === 0 ? 'Try passing this card first.' : 'Try liking this card first.');
        advance();
      }} />
    </div> : <aside className="content-card guide-example">
      {StepIcon && <StepIcon size={31} aria-hidden="true" />}
      {step === 2 ? <><h2>You matched</h2><p>“What would make a winter afternoon on campus more fun?”</p></>
        : step === 3 ? <><h2>BIT Canteen</h2><p>Review the date and time in IST, then accept or suggest another time.</p></>
        : <><h2>Meetup check-in</h2><p>Check in on arrival and use the partner QR to confirm the swap.</p></>}
    </aside>}
  </section>;
}
