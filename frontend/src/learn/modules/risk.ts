import type { Module } from '../types';
import { bars, checklist, example, formula, h, keyIdea, note, p, steps, table, tryIt, watchOut } from '../blocks';

export const risk: Module = {
  slug: 'risk',
  title: 'Risk and the person trading',
  blurb:
    'Start with the loss, do the arithmetic out loud, and only then talk about behaviour. Size, stops, drawdowns and heat — written before the session, not negotiated during it.',
  level: 'Intermediate',
  outcome:
    'You can size any trade from a fixed rupee risk budget, state what a stop can and cannot do, read a drawdown honestly, keep a journal you review, and total the risk of all open positions before adding one more.',
  prereqs: ['market', 'money'],
  project: {
    title: 'Fill in your one-page risk sheet',
    description:
      'Account size, per-trade risk, daily loss limit, maximum heat and your post-loss rule — numbers first, written before the next paper session.',
    href: '/paper',
  },
  chapters: [
    {
      slug: 'size',
      title: 'Size from the loss, not from the lot you fancy',
      strap: 'Quantity is the one thing you fully choose. Derive it from the rupees you can lose and the price that proves you wrong.',
      minutes: 9,
      outcomes: [
        'Compute quantity from account × risk %, divided by entry-to-stop distance.',
        'Read trades in R-multiples so different sizes stay comparable.',
        'Round quantity down and check position value separately from rupee risk.',
      ],
      blocks: [
        p(
          'Beginners choose a quantity first — a round number, whatever feels like a real trade — then discover the loss afterwards. Reverse it. Fix two numbers while calm: the rupees you will lose if the thesis fails, and the price at which it has failed. Quantity falls out of those two. The market chooses the path; you choose how much of the account that path may touch.',
        ),
        h('The risk budget comes first'),
        p(
          'Classroom examples often risk 0.5% or 1% of equity per trade — not magic numbers, but survivable ones: small enough to be wrong repeatedly and still be trading while you learn whether any edge exists. On ₹1,00,000, that is ₹500 or ₹1,000. That rupee figure is the budget. Confidence does not widen it; confidence only makes people forget it. A tight stop allows more shares for the same budget, a wide stop forces fewer — the trade-off is noise tolerance versus reward per trade, priced in rupees before entry.',
        ),
        formula(
          'Size from the loss',
          'Rupee risk = Account × risk % (₹1,00,000 × 1% = ₹1,000)',
          'Distance = Entry − Stop (₹500 − ₹480 = ₹20)',
          'Quantity = Rupee risk ÷ Distance (₹1,000 ÷ ₹20 = 50 shares)',
          'Round DOWN. Rounding up spends risk you did not budget.',
        ),
        example(
          'Two budgets, same account',
          'Account ₹1,00,000. Entry ₹500, stop ₹480, distance ₹20.',
          'At 1% (₹1,000): 50 shares, position value ₹25,000, planned loss ₹1,000.',
          'At 0.5% (₹500): 25 shares, position value ₹12,500, planned loss ₹500.',
          'At stop ₹490 (distance ₹10), 1% buys 100 shares — ₹50,000 of stock risking the same ₹1,000, if a gap does not intervene.',
        ),
        p(
          'Position value and rupee risk are different checks. ₹50,000 of stock risking ₹1,000 to the stop can lose far more if price gaps through it — the next chapter. Leverage makes this sharper: position value can exceed the account while the risk formula still looks innocent, until a gap makes the two meet cruelly.',
        ),
        bars(
          'What a ₹1,000 risk budget buys at different stop distances',
          [
            { label: '₹5 away', value: 200, display: '200 shares', tone: 'up' },
            { label: '₹10 away', value: 100, display: '100 shares', tone: 'neutral' },
            { label: '₹20 away', value: 50, display: '50 shares', tone: 'amber' },
            { label: '₹40 away', value: 25, display: '25 shares', tone: 'down' },
          ],
          'shares',
        ),
        p(
          'Now measure results in R-multiples: 1R is the rupees planned to be risked. Lose the planned ₹1,000 and you took −1R. Make ₹2,500 on ₹1,000 risked and it is +2.5R. Gap through and lose ₹3,000 and the journal honestly says −3R, not “about one_risk”. R lets a ₹200 trade and a ₹2,000 trade sit in one weekly review: did the plan size the loss, did the exit obey, did the strategy earn R on average?',
        ),
        table(
          'Four trades in R',
          ['Trade', 'Planned risk', 'Exit', 'Result'],
          [
            ['A', '₹1,000', 'Stopped as planned', '−1R'],
            ['B', '₹1,000', 'Target reached, +₹2,000', '+2R'],
            ['C', '₹500', 'Gapped through stop, −₹1,500', '−3R'],
            ['D', '₹500', 'Small win, +₹250', '+0.5R'],
          ],
        ),
        p(
          'The R column sums to −1.5R; the rupee column alone would let trade C shout over better decisions. R separates three questions feelings merge: sizing quality, exit discipline, and the strategy’s own average. Keep rupees for rent — judge the method in R.',
        ),
        watchOut(
          'Beware “optimal size” formulas',
          'Some rules convert an estimated win rate and payoff into a supposedly best betting fraction. Treat any such number as a warning: it is only as good as the guessed edge fed into it, assumes you can keep that size through long losing runs, and turns small estimation errors into huge stakes. A fixed, boring fraction you can survive twenty losses on beats an impressive one built on a guess.',
        ),
        keyIdea(
          'Quantity = rupees you can lose ÷ distance to the price that proves you wrong. No invalidation price, no size yet.',
        ),
        tryIt(
          'Pick a watchlist stock. Write entry, stop and account size, then compute quantity at 0.5% and 1% before looking at anything else.',
        ),
        note(
          'Paper fills here carry a small slippage, a fair rehearsal for sizing arithmetic. They do not make a paper quantity feel like cash. If ₹1,000 at risk would change your sleep, the honest budget is smaller.',
        ),
      ],
      takeaways: [
        'Size = (account × risk %) ÷ (entry − stop). Round down, always.',
        'Position value and rupee risk are separate checks; gaps make the second the larger truth.',
        'Judge trades in R so gaps, small wins and planned losses stay comparable.',
        'A boring fixed risk fraction beats an “optimal” one built on a guessed edge.',
      ],
      terms: [
        { term: 'Risk budget', definition: 'Fixed rupees or % of account accepted as loss on one idea if wrong, set before entry.' },
        {
          term: 'R-multiple',
          definition: 'Result divided by rupees planned to be risked. −1R is a planned loss taken in full; +2R made twice the risk.',
        },
        {
          term: 'Position value',
          definition: 'Quantity × price. Distinct from rupee risk, which a gap can multiply far beyond the stop plan.',
        },
        {
          term: 'Invalidation price',
          definition: 'Price at which the thesis is wrong and the plan exits — derived from the idea, not from comfort.',
        },
      ],
      practice: [
        'On /watchlist, pick one liquid stock. Compute quantity at 0.5% and 1% of a ₹1,00,000 example account, and note position value each time.',
        'In /paper, place one practice trade sized by the formula (rounded down). Record planned risk in rupees and R before checking the result.',
        'Start a notebook page: entry, stop, distance, quantity, rupees risked, exit, result in R. Fill row one from the watchlist exercise.',
      ],
      quiz: [
        {
          prompt:
            'Account ₹1,00,000, risk 1%, entry ₹250, stop ₹240. How many shares does the formula allow?',
          choices: ['10 shares', '250 shares', '1,000 shares', '100 shares'],
          answer: 3,
          why: 'Risk budget ₹1,000 ÷ distance ₹10 = 100 shares. Confidence and lot habits play no part.',
        },
        {
          prompt:
            'A trade planned to risk ₹800 loses ₹2,000 through a gap. In R-multiples:',
          choices: ['−2.5R', '−0.4R', '−1R', '−8R'],
          answer: 0,
          why: '₹2,000 ÷ ₹800 = 2.5R lost. The plan said −1R; the gap made −2.5R, and the journal should say so.',
        },
        {
          prompt:
            'You widen the stop from ₹10 to ₹20 away but keep quantity. Planned rupee loss has:',
          choices: [
            'Stayed the same — quantity did not change',
            'Doubled — distance × quantity doubled, so quantity must halve to keep the budget',
            'Halved, because wider stops are safer',
            'Vanished, because a wider stop is rarely hit',
          ],
          answer: 1,
          why: 'Planned loss = distance × quantity. Doubling distance at fixed quantity doubles it. Halve quantity to keep the same budget.',
        },
      ],
    },
    {
      slug: 'stops',
      title: 'A stop is an instruction, not a floor',
      strap: 'A stop promises an attempt to exit, not a price. Gaps, circuits and thin books decide what you actually get.',
      minutes: 9,
      outcomes: [
        'Distinguish stop (invalidation), target (profit plan) and the fill actually received.',
        'Size for a worse case than the stop: gap, circuit lock, illiquid book.',
        'Refuse trades whose plausible worse case breaks the account’s week.',
      ],
      blocks: [
        p(
          'A stop-loss is often spoken of as a floor under your loss. It is an instruction: when price trades at or through your trigger, convert my order into an exit attempt. Price, speed and success of that attempt are set by the other side of the book. On a slow decline the fill is near the trigger. Through a gap or a circuit, “near” can be a long way off — and the difference is charged to you, not to the order type.',
        ),
        h('Stop, target, fill: three different things'),
        p(
          'The stop answers “where is the idea wrong?” The target answers “where would I leave satisfied?” Both are plans written while calm. The fill answers neither — it is whatever the auction gives your instruction. Confusing plan with fill is how a sized ₹1,000 loss becomes ₹3,000, and the trader blames the market for breaking a promise the order never made.',
        ),
        example(
          'Planned −1R, actual −2.5R',
          'Buy 50 at ₹200, stop ₹190. Planned loss: 50 × ₹10 = ₹500.',
          'Overnight news gaps the open to ₹175; the stop triggers into the open.',
          'Filled near ₹175: loss 50 × ₹25 = ₹1,250 = −2.5R.',
          'The stop worked exactly as an instruction works. It never promised ₹190.',
        ),
        p(
          'Gaps follow overnight news, results and thin trading. A circuit limit is harsher: price cannot print beyond a band, so sellers can queue with no permitted buyers to meet them — you may be unable to exit that day at any allowed price. Liquidity is the quiet version: a wide spread and thin book mean your exit walks down levels that barely exist, and your average fill trails the last price you watched.',
        ),
        table(
          'How stops under-deliver — and the pre-entry question',
          ['Situation', 'What happens', 'Ask before entry'],
          [
            ['Gap at open', 'Trigger jumped; fill far through the stop', 'Can the account take 2–3× planned loss overnight?'],
            ['Circuit lock', 'Band stops prints; exit may be impossible that day', 'Has this name locked before?'],
            ['Thin book', 'Exit walks the book; average fill worse than trigger', 'Can I exit my size near the touch normally?'],
            ['News / stale feed', 'Trigger fires late or on gappy data', 'What price am I actually reacting to?'],
          ],
        ),
        p(
          'None of this argues against stops. It argues for sizing to a worse case: if this gaps to 2R or 3R through the stop, does the week survive? If not, quantity is too large for the instrument, whatever the formula said. Earnings dates, circuit history, wide spreads and size large versus daily volume all argue for smaller size — or zero, which is also a quantity. The target deserves equal scepticism: it is a plan to leave satisfied, not a promise of buyers waiting at that price.',
        ),
        steps(
          'Stress the stop before you enter',
          'Write planned loss (distance × quantity) and label it 1R.',
          'Write the plausible worse case in R: gap, circuit lock, or walking the book.',
          'Check earnings, announcements and recent circuit history.',
          'Check spread and volume against your intended quantity.',
          'If the worse case breaks your daily or weekly limit, shrink or skip.',
        ),
        watchOut(
          'Cancelling a stop is a new trade',
          'Removing or widening a stop because price is “about to bounce” is a fresh decision made while losing, usually with no new thesis written. The invalidation case had to be made before entry. Mid-trade, any exit change needs a new written thesis, new rupee risk and a new exit — or keep the original instruction.',
        ),
        keyIdea('The stop controls your attempt to exit. Size must survive the fill, not the trigger.'),
        tryIt(
          'On /watchlist, imagine a bad overnight gap of 5% in a chart you follow. Compute the loss on a formula-sized position. If it breaks your week, the size — not the stop — is the problem.',
        ),
        note(
          'Trigger behaviour and circuit rules are set by exchange and broker and change over time. Learn the shape here — an instruction, filled by an auction — and check your broker’s current documentation. This terminal places no live orders.',
        ),
      ],
      takeaways: [
        'A stop guarantees an exit attempt at trigger, never the trigger as your fill price.',
        'Size to the worse case — gap, circuit, thin book — until that case is survivable.',
        'A target is a profit plan, not a promise of buyers at that price.',
        'Changing a stop mid-trade is a new decision: write it as one or do not make it.',
      ],
      terms: [
        { term: 'Stop-loss order', definition: 'Instruction to exit when price reaches a trigger. It becomes marketable then; the book sets the fill.' },
        { term: 'Gap', definition: 'Jump between previous close and next prints, often at the open, which can carry price straight through a stop.' },
        {
          term: 'Circuit limit',
          definition: 'Exchange band beyond which a security cannot trade for a period; exit may be impossible at any permitted price.',
        },
        { term: 'Exit slippage', definition: 'Difference between envisioned trigger price and average fill, worsened by gaps and thin books.' },
      ],
      practice: [
        'On /watchlist, check one name’s spread and volume. Write its stress test: planned loss in R and a plausible 2R–3R worse case.',
        'In /paper, take one trade with a written stop and record fill versus trigger in rupees on your journal page.',
        'List three instruments from /insights you would refuse to hold overnight — gap or circuit risk — one line each on why.',
      ],
      quiz: [
        {
          prompt:
            'Buy 100 at ₹300, stop ₹290. News gaps the open to ₹270 and fills the stop there. Loss:',
          choices: [
            '₹3,000 — three times the planned ₹1,000, because the open set the fill',
            '₹1,000, the planned loss to the stop',
            '₹100, because a stop protects the trigger gap',
            'Nothing; gaps cancel stop orders',
          ],
          answer: 0,
          why: '100 × ₹30 = ₹3,000. The stop triggered an attempt; the open auction priced it. Planned was 100 × ₹10.',
        },
        {
          prompt:
            'A stock locks at its lower circuit while you hold a long with a stop below the close. Honestly:',
          choices: [
            'You will exit at the stop tomorrow for certain',
            'The exchange will buy your shares at the last close',
            'You may be unable to exit at any allowed price that day; the trap was accepted at entry sizing',
            'Circuits bind only sellers, so longs are unaffected',
          ],
          answer: 2,
          why: 'A binding circuit can trap one side entirely. The time to price that trap is before entry, in the size you choose.',
        },
        {
          prompt:
            'Price falls mid-trade and you want to move the stop down expecting a bounce. The disciplined reading:',
          choices: [
            'Still the original plan, since the trade is unchanged',
            'Required, because stops must follow price',
            'A way to cut your planned loss without writing anything',
            'A new decision made while losing — new thesis, new rupee risk, new exit in writing, or no change',
          ],
          answer: 3,
          why: 'The original plan included its exit. Editing it under stress is a new trade and should be written and judged as one.',
        },
      ],
    },
    {
      slug: 'drawdown',
      title: 'Drawdown: the hole is deeper on the way back',
      strap: 'Losses and recoveries are not symmetric percentages. Deep holes demand disproportionate climbs, and arithmetic does not care about hope.',
      minutes: 8,
      outcomes: [
        'Convert any percentage loss into the gain needed to return to the peak.',
        'Measure drawdown from peak equity, not from the original deposit.',
        'See why small per-trade risk makes losing streaks survivable.',
      ],
      blocks: [
        p(
          'Getting back is harder than falling down, and not by a little. Percentages are computed on what is left: lose 10% of ₹1,00,000, hold ₹90,000, and the ₹10,000 climb back is +11% on what remains. The deeper the hole, the more lopsided that arithmetic becomes, until a large loss demands a gain no steady method is entitled to promise.',
        ),
        h('The recovery table'),
        bars(
          'Gain needed to recover from a loss',
          [
            { label: '−10%', value: 11, display: '+11% needed', tone: 'neutral' },
            { label: '−25%', value: 33, display: '+33% needed', tone: 'amber' },
            { label: '−50%', value: 100, display: '+100% needed', tone: 'down' },
            { label: '−75%', value: 300, display: '+300% needed', tone: 'down' },
          ],
          '%',
        ),
        formula(
          'Recovery arithmetic',
          'Gain needed = Loss % ÷ (100% − Loss %)',
          '−25%: 25 ÷ 75 = +33% (₹75,000 needs +₹25,000 to reach ₹1,00,000)',
          '−50%: 50 ÷ 50 = +100% (₹50,000 must double); −75%: +300% (₹25,000 must quadruple)',
        ),
        p(
          'Drawdown is measured from peak equity, not from the deposit. A new high resets the peak; the next fall is judged from there. People who quietly renegotiate the reference point — “only down from what I put in” — forget the peak future gains must actually reclaim. Recovery is to the peak. There is no other honest finish line, and the market does not grade on deposits.',
        ),
        p(
          'A concrete peak example keeps the definition honest. Deposit ₹1,00,000, climb to a ₹1,40,000 peak, then fall back to ₹1,00,000. From the deposit you are “even”; from the peak you are down 1 − 1/1.4 ≈ 29%, and reclaiming ₹1,40,000 needs +40% on the current balance. The deposit framing flatters; the peak framing is what your next twelve months must actually earn back.',
        ),
        example(
          'Same streak, different account',
          '10 losses at 1% risk: 0.99^10 ≈ 0.904, about −9.6%. Recovery needs ≈ +11%.',
          '10 losses at 5% risk: 0.95^10 ≈ 0.599, about −40%. Recovery needs ≈ +67%.',
          'Twenty losses: 0.5% risk ≈ −9.5%; 1% ≈ −18.2%; 5% ≈ −64.2% (needs ≈ +179%).',
          'Sizing decides which story a streak may tell. Small size does not make a bad method good; it makes discovery survivable.',
        ),
        p(
          'Two methods with the same average can therefore be different propositions. One that gains steadily and once loses half the account asks its trader to live through a year of climbing out — with broken confidence and the temptation to double size. Averages summarise; paths are lived. Drawdown is the part of the path that decides whether you are still trading when the average gets its turn.',
        ),
        watchOut(
          'Do not average away the hole',
          'A fine multi-year average can contain a drawdown that would have ended the account mid-record. Always ask for the worst peak-to-trough fall and its required recovery gain. If a record here shows no equity path or too few trades to have met a bad stretch, that drawdown is unknown — not zero.',
        ),
        keyIdea('Recovery % = loss ÷ what remains. Halving the account means doubling what is left — stay climbable.'),
        tryIt(
          'On /paper, find current equity and peak if shown. Compute the gain needed to return to the peak and write it at the top of your journal.',
        ),
        note(
          'Paper equity here can be empty or based on very few runs. An empty curve proves nothing about drawdown; “no drawdown shown” means unknown, never none.',
        ),
      ],
      takeaways: [
        '−10% needs +11%, −25% needs +33%, −50% needs +100%, −75% needs +300%.',
        'Drawdown is from peak equity; a new high resets the peak.',
        'At 5% risk, 20 straight losses erase roughly two-thirds of the account; at 0.5%, under a tenth.',
        'Judge a method by its worst hole and climb out, not by its average alone.',
      ],
      terms: [
        { term: 'Drawdown', definition: 'Fall from peak equity to a later trough, in rupees or percent, before a new high.' },
        { term: 'Recovery gain', definition: 'Percentage gain needed on the diminished balance to regain the peak: loss ÷ fraction remaining.' },
        { term: 'Peak equity', definition: 'Highest account value reached. Drawdowns measure from here; it resets at each new high.' },
        { term: 'Losing streak', definition: 'A run of consecutive losses whose damage compounds with per-trade size.' },
      ],
      practice: [
        'Write the recovery table from memory (−10/−25/−50/−75% and required gains), then check it against the bars block.',
        'On /paper, compute the recovery percentage from any shown peak-to-current fall. If no curve exists yet, write “unknown yet”.',
        'For a ₹1,00,000 example account, note the rupee loss after 10 straight losses at 0.5%, 1% and 5% risk.',
      ],
      quiz: [
        {
          prompt:
            'An account falls 25% from peak to ₹75,000. Gain required to return to the peak:',
          choices: ['+25%', '+50%', '+33%', '+100%'],
          answer: 2,
          why: '₹25,000 ÷ ₹75,000 = 33%. After a loss, the denominator is what remains, not what was lost.',
        },
        {
          prompt:
            'Risking 1% per trade, 10 straight losses leave the account approximately:',
          choices: [
            'Down about 9.6%, needing about +11% back',
            'Down exactly 10%, needing exactly +10% back',
            'Unchanged, because percent risk resets',
            'Down 50%, needing +100% back',
          ],
          answer: 0,
          why: '0.99^10 ≈ 0.904. Compounding makes the fall slightly under 10%, but recovery from 90.4 still needs a little over +11%.',
        },
        {
          prompt:
            'Peak was 1.4× the deposit; the account is now back at the deposit. It is:',
          choices: [
            'Fully recovered — deposits are the reference',
            'Still in drawdown: about −29% from peak (1 − 1/1.4), needing ≈ +40% to reclaim the peak',
            'Up 40% on the year',
            'Unmeasurable without the index',
          ],
          answer: 1,
          why: 'Drawdown is from the peak. At 1/1.4 of peak the fall is ≈29%, and reclaiming the peak needs +40% on the current balance.',
        },
      ],
    },
    {
      slug: 'the-person',
      title: 'Revenge, FOMO and the other ways you trade yourself',
      strap: 'The chart is rarely the loudest input. Four named biases rewrite your size after the fact — unless the rewrite was scheduled before.',
      minutes: 10,
      outcomes: [
        'Recognise revenge, FOMO, overconfidence and house-money effects in recent trades.',
        'Explain how each bias edits size, entry timing or exits.',
        'Replace willpower with a precommitted cooling-off rule.',
      ],
      blocks: [
        p(
          'After stops, sizing formulas and drawdown tables, the largest remaining source of loss is the person reading them. Biases do not feel like errors from inside: revenge feels like determination, FOMO like participation, overconfidence like earned skill, house money like playing with profit. Each arrives dressed as a reason and edits the plan — usually the size — at the exact moment the plan was meant to protect you.',
        ),
        h('Four biases, four edits'),
        p(
          'Revenge trading follows a loss: the next trade must win it back, so size rises or the stop stretches. The market keeps no ledger of your morning and owes nothing; a larger next bet is a worse risk decision made for emotional reasons. FOMO follows someone else’s gain or a price already moved: you enter late, at a worse price with a wider stop, buying the remainder after the easy part. Overconfidence follows wins: five kind trades feel like measured skill, yet a coin-flip method produces five-win streaks regularly — and the edit is again size, creeping up. House money is its cousin: winnings feel less real than deposits, so the gain is gambled back loosely. It is still the account’s money.',
        ),
        table(
          'Bias, feeling, edit, antidote',
          ['Bias', 'Feels like', 'The edit', 'Precommitted antidote'],
          [
            ['Revenge', '“Win it back today”', 'Size up, stop out further after a loss', 'No size change after a loss; loss limit ends the day'],
            ['FOMO', '“Leaving without me”', 'Late entry, worse price, wider stop', 'Planned prices only; missed trades logged, not chased'],
            ['Overconfidence', '“I have cracked it”', 'Risk % creeps up after wins', 'Risk % changes only at a scheduled monthly review'],
            ['House money', '“Only the profit”', 'Loose stops, doubled size with winnings', 'One account, one rule; booked profits are capital'],
          ],
        ),
        example(
          'House money, priced',
          '₹1,00,000 account, +₹10,000 month. Trader risks 2% (“only winnings”) instead of 1%.',
          'Two −1R losses at new size: 2 × ₹2,000 = ₹4,000 gone.',
          'At 1% the same losses cost ₹2,000. The extra ₹2,000 bought only the feeling of playing free.',
        ),
        p(
          'Notice every antidote is a rule made in advance, not virtue summoned later. Willpower is a fair-weather instrument, strongest when least needed. A cooling-off rule — after two losses stand away; at the daily limit, flat until tomorrow; no size change today after a win or a loss — works because the calm version of you wrote it. Circumstances that feel exceptional are usually the bias arriving on schedule. And doing nothing is a real position: cash has opportunity cost but no slippage, gap or margin call. A plan that permits “no trade today” survives; one that must opine daily manufactures trades.',
        ),
        steps(
          'A cooling-off protocol, written before the session',
          'After any loss: next size unchanged — or the day ends. Pick one now.',
          'At the daily rupee loss limit: no new trades today, whatever the chart does.',
          'After a large win: no size increase today.',
          'Cannot state this thesis without mentioning the last result? Close the terminal for a set interval.',
          'Write the urge in one journal line, then follow the written rule.',
        ),
        watchOut(
          'Naming a bias is not curing it',
          'Labelling an urge “FOMO” while obeying it is commentary. The cure is structural: precommitted size, a daily limit that ends trading, planned prices only, and a journal that records urge-versus-action so the weekly review can count the edits. Same edit three weeks running? Change the fence, not the vocabulary.',
        ),
        keyIdea('Biases edit size first. Freeze size by rules written while calm; log behaviour, do not steer by it.'),
        tryIt(
          'Mark your last ten paper trades on /paper: where did size, timing or exit change because of the previous result? Count them before the next chapter.',
        ),
        note(
          'Paper cannot reproduce the stress of real losses, so a bias absent on paper may still appear with cash. That argues for cautious sizing later — not for skipping the behavioural work.',
        ),
      ],
      takeaways: [
        'Revenge, FOMO, overconfidence and house money mainly edit size, entry price or exits.',
        'Antidotes are precommitted: fixed risk %, daily limit, cooling-off, planned prices only.',
        'Cash and no-trade days are positions; a plan that cannot be flat invents trades.',
        'Journal the urge in one line — then count the edits weekly and fence the repeat offenders.',
      ],
      terms: [
        { term: 'Revenge trading', definition: 'Raising size or loosening exits after a loss to win it back, replacing thesis with mood.' },
        { term: 'FOMO', definition: 'Entering late because price moved or others profit, accepting worse prices and wider risk.' },
        { term: 'Overconfidence', definition: 'Treating a short winning streak as proof of skill and raising risk beyond the written plan.' },
        { term: 'House-money effect', definition: 'Risking recent winnings more loosely than deposited capital, as if profit rupees were free.' },
      ],
      practice: [
        'Tag your last ten /paper trades for the bias behind any size or timing change. Write the count atop your journal page.',
        'Write your cooling-off rule in one sentence (“Two losses or ₹1,500 down: done for the day”) and pin it beside your watchlist.',
        'On /insights, log one sharp mover you deliberately did not trade, and what FOMO entry would have paid.',
      ],
      quiz: [
        {
          prompt:
            'After losing ₹2,000 this morning you double size to recover by lunch. The failure is:',
          choices: [
            'None — recovery pace is a valid sizing input',
            'The next trade is paying for the last one; the market keeps no such tab, and planned loss just doubled',
            'Doubling improves the win rate',
            'Paper accounts forbid size changes',
          ],
          answer: 1,
          why: 'Size comes from the risk budget and current thesis. “Win it back” is not a thesis, and doubling quietly doubles planned loss.',
        },
        {
          prompt:
            'Five wins in a row prompt raising risk from 1% to 3%, the winnings called “house money”. Two losses at the new size cost:',
          choices: [
            '2% of the account, same as before',
            'Nothing of the trader’s own money',
            'Only paper profits, by definition',
            '6% of the account — triple the original rule’s damage',
          ],
          answer: 3,
          why: 'Two losses at 3% = 6%. Booked profits are capital; the house-money label does not change whose money is lost.',
        },
        {
          prompt:
            'A stock already rose sharply; you missed the planned entry, and the plan allows planned prices only. The planned response:',
          choices: [
            'Log the missed trade, keep the price rule, let the move go',
            'Enter anyway; momentum validates late entries',
            'Widen the stop so the chase feels safer',
            'Double size to compensate for lateness',
          ],
          answer: 0,
          why: 'FOMO’s edit is a worse entry and wider stop. The structural antidote: planned prices only, missed trades recorded, no chasing.',
        },
      ],
    },
    {
      slug: 'journal-and-review',
      title: 'Journal every trade, review every week',
      strap: 'A journal records the rule, the size and the exit you promised — then whether you obeyed. Memory is an unreliable witness.',
      minutes: 10,
      outcomes: [
        'Record pre-trade, in-trade and post-trade fields that make a trade auditable.',
        'Run a weekly review separating result, process and rule adherence.',
        'Fix recurring errors by tag count instead of by rewritten memory.',
      ],
      blocks: [
        p(
          'Without a journal, your history is a story you retell — and retelling edits. Wins become skill, losses become bad luck, the rule-breaking trade quietly leaves memory. A journal written at three fixed moments turns the session into evidence. It needs fields, filled in order, short enough to write while the market moves. The discipline is the point: a plan written before entry cannot be retroactively invented after the result.',
        ),
        h('Three moments, three field sets'),
        table(
          'Journal fields by moment',
          ['Moment', 'Fields', 'Why'],
          [
            ['Before', 'Date, instrument, one-line thesis, planned entry, stop, quantity, rupees + % risked, target/time exit, known events', 'Fixes the plan before the outcome'],
            ['During', 'Actual fills/prices, costs if shown, actions taken and why, times', 'Separates plan from improvisation'],
            ['After', 'Exit reason, result in ₹ and R, rule followed Y/N, error tag, one-line lesson', 'Makes the week countable'],
          ],
        ),
        p(
          'Two fields do the heavy lifting. Rupees risked, written before entry, makes “I meant to risk less” a checkable claim. Rule-followed, marked after exit, separates the questions feelings merge: a losing week with rules followed indicts the strategy; a losing week with rules broken indicts the trader. Abandoning a sound rule after a rule-breaking loss — or keeping a broken process because luck paid it — is the classic confusion this one Y/N prevents.',
        ),
        example(
          'One week in R',
          'Eight trades, 1R = ₹1,000: +2, −1, −1, +0.5, −1, +3, −1, +1 (in R). Sum = +2.5R = +₹2,500 at planned fills, before costs.',
          'Rules followed on 6 of 8. Both breaks tagged “moved stop”, together costing an extra −0.8R.',
          'The weekly question is not “did I make money?” but “what did the rule earn, and what did I subtract?”',
        ),
        p(
          'The weekly review is a fixed, short appointment: total in R and rupees, average win/loss in R, largest loss in R, adherence count, breaks by tag, and costs as their own line — gross versus net, side by side. Patterns live in counts. One moved stop is an incident; the same tag four weeks running is a policy your behaviour adopted silently, needing a fence at the review: smaller size, a hard daily limit, or a deliberate rule change. Never a mid-session edit.',
        ),
        steps(
          'The 20-minute weekly review',
          'Total the week in R and rupees; note costs separately where shown.',
          'Average win R, average loss R, expectancy per trade in R.',
          'Count rule-followed trades; list every break with its tag.',
          'Trace the single worst loss in R to plan, fill or behaviour.',
          'Choose at most two changes for next week. Freeze everything else.',
        ),
        checklist(
          'A journal entry is complete when it has',
          'Pre-trade plan: thesis, entry, stop, quantity, rupees and % risked.',
          'Actual fills, with any mid-trade change and its reason.',
          'Exit reason and result in ₹ and R. Rule-followed Y/N, error tag if N.',
          'One-line lesson; feelings, if any, confined to that line.',
        ),
        watchOut(
          'Do not edit the journal after seeing the result',
          'Rewriting Thursday’s thesis to match Friday’s price destroys the journal’s purpose. Amendments get dates; overwrites get discarded as evidence. An amended journal is a record — an edited one is fan fiction.',
        ),
        keyIdea('Journal the plan before, actions during, verdict after. Review weekly in R and adherence counts.'),
        tryIt(
          'Take the latest closed trade on /paper and reconstruct its three field sets. Every field you cannot fill is your first journal upgrade.',
        ),
        note(
          'If /paper shows no trades yet, that is an empty record, not a clean one. Start with the next session’s pre-trade plan; “no trades — feed quiet” written honestly beats a history rebuilt from memory.',
        ),
      ],
      takeaways: [
        'Write the plan before entry — thesis, entry, stop, quantity, rupees risked. Fields do not bend; memory does.',
        'Mark rule-followed Y/N per trade and tag breaks. Tag counts are the weekly review.',
        'Review in R and rupees: totals, averages, worst loss, adherence, cost drag.',
        'Change at most two things weekly, at the review. Amendments are dated; never overwrite.',
      ],
      terms: [
        { term: 'Pre-trade plan', definition: 'Written thesis, entry, stop, quantity and rupees risked, recorded before the outcome is known.' },
        { term: 'Error tag', definition: 'Short label for a rule break — moved stop, oversized, chased, revenge — counted weekly to expose patterns.' },
        { term: 'Rule adherence', definition: 'Share of trades executed exactly as written; separates trader error from strategy error.' },
        { term: 'Expectancy (per trade)', definition: 'Average result per trade after costs, in ₹ or R: win%×avg win − loss%×avg loss − avg cost.' },
      ],
      practice: [
        'Build the three-field-set template in a notebook and use it for every /paper trade this week.',
        'Reconcile your journal’s weekly R total against the /paper ledger. Note any discrepancy and its cause.',
        'Write the week’s review in five lines: total R, average win/loss R, adherence, top tag, two changes maximum.',
      ],
      quiz: [
        {
          prompt:
            'Week in R: +2, −1, −1, +0.5, −1, +3, −1, +1 with 1R = ₹1,000. Planned-fill result before costs:',
          choices: ['−2.5R (−₹2,500)', '+0.5R (+₹500)', '+2.5R (+₹2,500)', 'Unknowable without prices'],
          answer: 2,
          why: '2 − 1 − 1 + 0.5 − 1 + 3 − 1 + 1 = +2.5R = +₹2,500 before costs and gap slippage.',
        },
        {
          prompt:
            'Which field best separates strategy error from trader error?',
          choices: [
            'A paragraph on how the trade felt',
            'Next day’s closing price',
            'The index level at exit',
            'Rule-followed Y/N with an error tag, per trade',
          ],
          answer: 3,
          why: 'Adherence tells whether losses came from the rule or from breaking it. Feelings get one line; they do not grade the strategy.',
        },
        {
          prompt:
            '“Moved stop” tags your review a third week running, ≈ −0.4R each time. The review-level response:',
          choices: [
            'Add a structural fence next week and change at most two things, deliberately',
            'Wait for a good week to wash it out',
            'Delete the tags so the record looks clean',
            'Abandon the strategy tonight, mid-review',
          ],
          answer: 0,
          why: 'Repeated tags are adopted policies. Fence them structurally at the review; everything else frozen.',
        },
      ],
    },
    {
      slug: 'portfolio-heat',
      title: 'Portfolio heat: three small bets can be one big one',
      strap: 'Per-trade risk is only honest in total. Correlated positions stop out together, and heat is what the account actually feels.',
      minutes: 10,
      outcomes: [
        'Compute heat: total planned loss across open positions, as % of account.',
        'Group positions by shared driver and budget each group once.',
        'Refuse the next trade when heat — not enthusiasm — is at its limit.',
      ],
      blocks: [
        p(
          'Sizing one trade at 1% feels prudent until six such trades are open. The account does not experience six separate 1% decisions; on a bad sector morning it experiences one 6% event, because correlated positions stop out together rather than politely one at a time. Portfolio heat is the honest total: planned losses summed across everything open, measured against the account, before the next trade is even considered.',
        ),
        formula(
          'Portfolio heat',
          'Heat (₹) = Σ(distance to stop × quantity) over all open positions',
          'Heat % = Heat ₹ ÷ Account × 100. Example: 3 × ₹1,000 on ₹1,00,000 = 3%.',
          'The ceiling applies to heat AFTER adding the new trade — and stressed at gap fills.',
        ),
        p(
          'Set a heat ceiling the way you set per-trade risk: written, boring, survivable. If the whole heat stopped out at once, is that a bad week or a broken account? A 2–3% ceiling on ₹1,00,000 (₹2,000–₹3,000 planned) sounds restrictive until a correlated cluster gaps to 2R each and turns “3% heat” into a realised 6% in one session — before any new decision could be taken.',
        ),
        example(
          'Three 1% trades that are one 6% trade',
          'Long three bank stocks, each planned to lose ₹1,000 (1%) at its stop. Total heat ₹3,000 = 3%.',
          'Sector selloff gaps all three through their stops at ₹2,000 loss each (2R).',
          'Actual loss ₹6,000 = 6% of the account in one morning. The lines said 1%, 1%, 1%; the account felt one event.',
        ),
        p(
          'Correlation is the multiplier inside heat. Positions sharing a driver — sector, index beta, commodity, currency — repeat each other rather than diversify. Three sector longs are one bet printed three times; an index long plus its heavyweight constituents is the same bet again. Group by what hurts everything at once, and budget each group as one trade’s risk split across its members. Haircut overlaps deliberately, or gaps will do it for you at worse prices.',
        ),
        table(
          'Grouping heat by shared driver',
          ['Group', 'Positions', 'Group planned loss', 'Treatment'],
          [
            ['Private banks', 'Bank A + Bank B', '₹2,000', 'One sector bet: single group budget, or cut sizes'],
            ['IT exporters', 'IT A', '₹1,000', 'Separate driver: full single-trade budget allowed'],
            ['Index overlap', 'Stock C + index long', '₹2,000 shared beta', 'Count the shared exposure once; reduce one leg'],
          ],
        ),
        bars(
          'Planned versus stressed heat, three correlated longs',
          [
            { label: 'Planned, 3 × 1%', value: 3, display: '3% of account', tone: 'neutral' },
            { label: 'Stressed gaps, 3 × 2%', value: 6, display: '6% of account', tone: 'down' },
          ],
          '% of account',
        ),
        steps(
          'Before adding any position',
          'List open positions with planned loss (distance × quantity) each.',
          'Add the new trade’s planned loss — that is prospective heat.',
          'Group by shared driver; name the single event that hurts the largest group.',
          'Cap each driver group at one trade’s budget, split across members.',
          'Compare prospective and stressed (2R-fill) heat with your ceiling. Either breaks it: smaller, or no trade.',
        ),
        p(
          'Heat also disciplines winning books. Unrealised profit does not reduce heat until the plan actually banks risk by moving the stop or trimming — otherwise the original planned loss remains the honest figure. “Only risking profits now” is house money in a portfolio costume, and heat arithmetic is how you refuse the costume.',
        ),
        watchOut(
          'Separate lines are not diversification',
          'Ten positions needing the same sector morning are one position with ten ticket sizes. Count drivers, not lines — and if you cannot name the shared driver, assume one exists. Markets usually can.',
        ),
        keyIdea('Heat is summed planned loss, grouped by driver, stressed to gap fills. The next trade must fit after it is added.'),
        tryIt(
          'List your /paper positions with planned loss each, group by driver, and write total plus stressed heat beside a 3% ceiling for the example account.',
        ),
        note(
          'A paper book with nothing open has zero heat and proves nothing. The test is the session where three ideas look good at once — exactly what the ceiling was written for.',
        ),
      ],
      takeaways: [
        'Heat = summed planned losses as % of account. Set a written ceiling, stressed at gap fills.',
        'Shared-driver positions are one bet repeated: budget the group, not each line.',
        'Unrealised profit does not cut heat until the plan banks risk by stop or trim.',
        'The next trade must fit the ceiling after addition — conviction does not amend it mid-session.',
      ],
      terms: [
        { term: 'Portfolio heat', definition: 'Total planned rupees lost if every open position exited at its stop, as % of equity.' },
        { term: 'Driver overlap', definition: 'Positions sharing a sector, index, commodity or currency driver, so they stop out together.' },
        { term: 'Heat ceiling', definition: 'Precommitted maximum total planned loss — and stressed version — across all open positions.' },
        { term: 'Overlapping bet', definition: 'A position whose success needs substantially the same event as an existing one: exposure without independence.' },
      ],
      practice: [
        'On /paper, compute heat % and stressed (2R) heat for open positions against a ₹1,00,000 account.',
        'Group your /watchlist candidates by nameable driver. Mark groups you would treat as a single bet.',
        'Date a notebook line setting your heat ceiling and per-driver budget in rupees for the example account.',
      ],
      quiz: [
        {
          prompt:
            'Account ₹1,00,000; three open positions each planned to lose ₹1,000 at their stops. Heat is:',
          choices: ['3%', '1%', '₹1,000', 'Unknowable until close'],
          answer: 0,
          why: 'Heat sums planned losses: ₹3,000 ÷ ₹1,00,000 = 3%. The account feels the total, not the per-trade label.',
        },
        {
          prompt:
            'Those three are all private banks; a sector gap fills each stop at 2R. Realised loss:',
          choices: [
            '₹1,000 — each trade was sized at 1%',
            '₹6,000 (6%) — one correlated morning, three times',
            '₹3,000, exactly the planned heat',
            'Zero; stops cannot gap',
          ],
          answer: 1,
          why: '3 × ₹2,000 = ₹6,000. Overlapping drivers are one bet, and the stressed column is the honest planning number.',
        },
        {
          prompt:
            'Ceiling is 3% heat and current planned heat is already 3%. A loved fourth idea, planned 1%, appears. Rule-consistent move:',
          choices: [
            'Add it — ceilings apply per trade',
            'Paper-narrow all stops so heat “looks” smaller, then add',
            'Raise the ceiling because this idea is strong',
            'Add only by cutting an existing correlated exposure so prospective stressed heat stays ≤ ceiling — otherwise pass',
          ],
          answer: 3,
          why: 'The ceiling binds the after-heat, stressed and grouped. Enthusiasm is not an amendment procedure.',
        },
      ],
    },
    {
      slug: 'a-sheet',
      title: 'Your one-page risk sheet, filled in',
      strap: 'One page, written before the session, numbers in ink. If it does not fit on a page, you have not chosen what you will obey.',
      minutes: 9,
      outcomes: [
        'Complete a risk sheet with per-trade, daily, weekly and heat limits in rupees.',
        'Write behaviour rules for post-loss, post-win and no-trade conditions in advance.',
        'Amend the sheet only at a scheduled review, keeping dated versions.',
      ],
      blocks: [
        p(
          'This module compresses into one page you write before the session and refuse to renegotiate after a fill. The page is not a strategy; it is the constitution a strategy trades under. It settles, while calm, the arguments the stressed trader would otherwise hold mid-session: how much one trade may lose, how much the day may lose, how much everything open may lose together, and what happens after a loss, a win, or a blank afternoon worth nothing.',
        ),
        table(
          'Example risk sheet — ₹1,00,000 trading account',
          ['Line', 'Written rule'],
          [
            ['Account', 'Trading sleeve ₹1,00,000 only. Emergency money stays outside the market'],
            ['Risk per trade', '0.5% = ₹500 planned maximum (1% only under two pre-written conditions)'],
            ['Daily loss limit', '₹1,500. Hit it: no new trades today, exits per plan'],
            ['Weekly loss limit', '₹3,000. Hit it: paper-only until Monday review'],
            ['Heat ceiling', '3% (₹3,000) planned across open positions, stressed at 2R fills; one driver group = one budget'],
            ['Sizing', 'Quantity = rupees risked ÷ (entry − stop), rounded down. No formula, no trade'],
            ['Instruments', 'Liquid watchlist names only. No overnight into results. No averaging down'],
            ['Exits', 'Stop and target/time exit written pre-entry. Moving a stop = new written trade'],
            ['Behaviour', 'After loss: size unchanged. After win: size unchanged. After limit: flat. No chasing missed entries'],
            ['Boundaries', 'No new trades after 14:30. Journal same day. Weekly review Sunday, max two changes'],
          ],
        ),
        p(
          'Read it as pre-decided arguments. The ₹1,500 daily limit is exactly three planned trades at ₹500 — the sheet counted your three losses on Sunday and scheduled your evening. The 14:30 cut-off exists because the late, tired trade is disproportionately the revenge or FOMO trade. The behaviour lines are deliberately dull: after wins and losses alike, size does not change today. Dull is the design goal; an exciting risk sheet was written by the part of you seeking permission.',
        ),
        example(
          'The sheet in action, Tuesday',
          'Two planned losses by 11:00: −₹500, −₹500. Daily total −₹1,000 of ₹1,500 allowed.',
          'A third valid setup appears; formula size ₹500 risk. The sheet permits exactly one more planned trade.',
          'It loses ₹500. Daily limit hit: no new trades, journal the tag, done.',
          'Without the page this is where revenge negotiates. With it, the negotiation ended on Sunday.',
        ),
        p(
          'Amendment discipline matters as much as contents. Revise the sheet only at the scheduled review, in writing, keeping old versions — a limit raised the week it was hit is a surrender with paperwork. The dated stack becomes your risk biography: limits kept, limits honestly renegotiated, lines broken and needing harder fences. No chart here tells that story as faithfully.',
        ),
        checklist(
          'Before your next paper session, the sheet must state',
          'Account, per-trade % converted to rupees.',
          'Daily and weekly rupee limits — and the exact action each triggers.',
          'Heat ceiling, per-driver budget, overlap rule.',
          'Allowed instruments, excluded situations, no-averaging-down line.',
          'Post-loss/post-win behaviour, session cut-off, review appointment.',
        ),
        p(
          'Be precise about what the sheet is not: not a strategy, not a return forecast, not permission for real money. The systems module builds the rulebook that trades inside limits like these. And no terminal feature substitutes for the page — this site’s paper caps and strategy parameters know nothing of your account or break-even psychology. Software can hold the numbers; only you can be bound by them.',
        ),
        steps(
          'Write tomorrow’s sheet in ten minutes',
          'Account figure and per-trade rupees at the top — multiply now, not per trade.',
          'Daily/weekly limits in rupees, with the action each triggers.',
          'Heat ceiling and allowed/excluded instruments as single lines.',
          'Four behaviour lines: after loss, after win, after limit, missed entry.',
          'Sign, date, pin it by the terminal. Amend only at the weekly review.',
        ),
        watchOut(
          'A sheet rewritten after losses is a diary',
          'If constraints are only discovered after being broken, the page documents behaviour rather than governing it. Keep dated versions, count breaks weekly, and fence repeat failures structurally — smaller size, hard broker-side limits where offered, paper-only weeks — rather than re-promising.',
        ),
        keyIdea('One page, rupees not adjectives, dated before the session. The sheet decides; the session obeys.'),
        tryIt(
          'Replace every number in the example table with yours for a ₹1,00,000 example account. Copy it beside /paper before the next practice trade.',
        ),
        note(
          'Quiet or empty feeds are normal here. The sheet applies: no data is no reason to improvise size or widen risk. Log “no trade — insufficient data” and keep the page intact.',
        ),
      ],
      takeaways: [
        'One page fixes per-trade, daily, weekly and heat limits before the session.',
        'Behaviour lines for loss, win, limit-hit and missed entries are written calm and frozen trading.',
        'Amend only at scheduled reviews, dated versions kept. Same-week raises are surrenders.',
        'The sheet is a constitution — not a strategy, not permission for real money.',
      ],
      terms: [
        { term: 'Risk sheet', definition: 'One-page precommitted limits — per-trade, daily, weekly, heat — plus behaviour and instrument rules.' },
        { term: 'Daily loss limit', definition: 'Rupee loss that ends trading for the day, written with its consequence: no new trades.' },
        { term: 'No averaging down', definition: 'Rule forbidding adds to a losing position, keeping planned risk at the pre-entry figure.' },
        { term: 'Amendment discipline', definition: 'Changing the sheet only at scheduled reviews, in writing, retaining dated versions.' },
      ],
      practice: [
        'Fill every line for your example account and pin it beside /paper. Run the next paper session under no other limits.',
        'Reconcile one session against the sheet: per-trade, daily-total and heat lines, each marked kept or broken.',
        'Enforce the sheet’s instrument list with /watchlist. Off-list trading needs a new dated sheet version first.',
      ],
      quiz: [
        {
          prompt:
            'Sheet: ₹500 per trade, ₹1,500 daily limit. Two planned losses by noon; a third valid setup appears. Correct reading:',
          choices: [
            'Day is over after any loss',
            'One more planned trade is allowed; a third loss hits the limit and ends new trades today',
            'Size may rise while the limit is unhit',
            'The limit applies only above ₹5,000',
          ],
          answer: 1,
          why: '3 × ₹500 = ₹1,500. The sheet counted this morning in advance: after the third planned loss, its written consequence applies.',
        },
        {
          prompt:
            'After three losing days you raise the daily limit that evening “for tomorrow”. This is:',
          choices: [
            'Legitimate, because it is written',
            'Amendment discipline working',
            'Required as limits follow performance',
            'A surrender with paperwork — revisions belong at the scheduled review, with fences for repeated breaks',
          ],
          answer: 3,
          why: 'Raising a limit the week it binds removes the fence when needed most. Honest revisions are dated, reviewed, and keep the old version.',
        },
        {
          prompt:
            'Which line belongs on a risk sheet but not in a strategy?',
          choices: [
            'The breakout entry condition',
            'The indicator timeframe',
            '“After a win, size does not change today”',
            'Each setup’s profit target',
          ],
          answer: 2,
          why: 'Behaviour rules are constitution, not setup. Entries and targets live in the rulebook; the sheet governs the trader around any rulebook.',
        },
      ],
    },
  ],
};
