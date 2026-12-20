import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, HeartHandshake, MapPin, ScanLine } from 'lucide-react';
import type { Card } from '../../backend/src/contracts';
import { SwipeCard } from './deck';

const practice: Card = {
  sharedInterests: [], isDemo: true, userId: 'practice', repScore: 100, verifiedSwapper: false, vibeTags: ['bookish', 'cozy'],
  wishlist: [
    { name: 'A paperback mystery', category: 'BOOKS' },
    { name: 'A tin of masala chai', category: 'SNACKS' },
    { name: 'A pocket notebook', category: 'STATIONERY' },
  ],
};

export function GiftfoldGuide({ onComplete, finishLabel }: { onComplete: () => void; finishLabel: string }) {
  const [step, setStep] = useState(0);
  const currentStep = useRef(step);
  currentStep.current = step;
  const [feedback, setFeedback] = useState('');
  const [practiceRound, setPracticeRound] = useState(0);
  function switchStep(next: number) { setStep(next); setFeedback(''); }
  const headings = ['Swipe left to pass', 'Request an exchange', 'Connect after a mutual like', 'Agree on a public meetup', 'Verify the exchange'];
  const stepContent = [
    { icon: HeartHandshake, copy: 'When both of you request an exchange with each other, Giftfold opens a private DM. Say hi, use the icebreaker, and work out what you’ll each bring.' },
    { icon: CalendarDays, copy: 'Open Meetup from Matches or a DM to propose a date, time, and public venue. Either partner can suggest changes. Both confirm the same proposal before it locks.' },
    { icon: ScanLine, copy: 'When you arrive, tap I’m Here. Show your meetup QR and scan your partner’s code to verify that you exchanged gifts.' },
  ];
  const info = stepContent[step - 2];
  const StepIcon = info?.icon;
  function advance() {
    if (step === headings.length - 1) onComplete();
    else switchStep(step + 1);
  }

  return <section className="guide-view" aria-label="How Giftfold works">
    <nav className="guide-steps" aria-label="Guide steps">
      {headings.map((heading, index) => <button key={heading} type="button" aria-current={index === step ? 'step' : undefined}
        onClick={() => switchStep(index)}>{index + 1}. {heading}</button>)}
    </nav>
    <div className="guide-copy">
      <span className="campus-mark"><MapPin size={15} /> BIT Patna</span>
      <p className="guide-count">Step {step + 1} of {headings.length}</p>
      <h1 aria-live="polite">{headings[step]}</h1>
      {step < 2 ? <p>{step === 0
        ? 'Drag this practice wishlist left if you’d rather see another. Pass and the left arrow key do the same thing.'
        : 'Drag right when the wishlist catches your interest. You can also tap Request exchange or press the right arrow key.'}</p>
        : <p>{info.copy}</p>}
      <div className="guide-actions">
        <button className="button secondary" disabled={step === 0} onClick={() => switchStep(step - 1)}><ArrowLeft size={17} /> Back</button>
        <button className="button primary" onClick={advance}>{step === headings.length - 1 ? finishLabel : 'Next'} <ArrowRight size={17} /></button>
        <button className="text-button" onClick={onComplete}>Skip guide</button>
      </div>
    </div>
    {step < 2 ? <div className="guide-practice wishlist-deck">
      <div className="deck-underlay deck-underlay-2" aria-hidden="true"><span>A little something thoughtful</span></div>
      <div className="deck-underlay deck-underlay-1" aria-hidden="true"><span>Another campus wishlist</span></div>
      <div className="deck-front">
      <SwipeCard practice key={step + '-' + practiceRound} card={practice} budget="Practice card" focusOnMount={step === 1} onChoose={async direction => {
        if (currentStep.current !== step) return;
        const expected = step === 0 ? 'LEFT' : 'RIGHT';
        if (direction === expected) {
          switchStep(step + 1);
          return;
        }
        setFeedback(step === 0 ? 'That requests an exchange. Swipe left or choose Pass to continue.'
          : 'That passes the wishlist. Swipe right or choose Request exchange to continue.');
        setPracticeRound(current => current + 1);
      }} />
      </div>
      <p className="guide-feedback" role="status">{feedback || 'Follow the swipe direction above to move to the next step.'}</p>
    </div> : <aside className="content-card guide-example">
      {StepIcon && <StepIcon size={31} aria-hidden="true" />}
      {step === 2 ? <><h2>You matched</h2><p>“What would make a winter afternoon on campus more fun?”</p></>
        : step === 3 ? <><h2>BIT Canteen</h2><p>Review the date and time in IST. Each partner confirms, or suggests another time.</p></>
        : <><h2>Meetup check-in</h2><p>Check in on arrival and use the partner QR to confirm the swap.</p></>}
    </aside>}
  </section>;
}
