import type { Module } from '../types';
import { bars, checklist, example, formula, h, keyIdea, note, p, steps, table, tryIt, ul, watchOut } from '../blocks';

export const systems: Module = {
  slug: 'systems',
  title: 'Trading systems: rules you can audit',
  blurb:
    'Turn a hunch into a falsifiable rulebook, read this terminal’s signals without worshipping them, interrogate backtests, price the toll, and let paper trading be the first honest test.',
  level: 'Advanced',
  outcome:
    'You can write an entry, exit, sizing and cooldown rulebook a stranger could reproduce, read terminal signals with limits named, audit a backtest for look-ahead and overfitting, compute expectancy after costs, and promote nothing past paper without evidence.',
  prereqs: ['risk', 'charts'],
  project: {
    title: 'Write one rulebook and paper-test it untouched',
    description:
      'Entry, exits, sizing, filters and cooldown on one page, then a hands-off paper run in /paper tallied against the frozen rules.',
    href: '/paper',
  },
  chapters: [
    {
      slug: 'a-bet',
      title: 'A system is a falsifiable bet',
      strap: '“It looks bullish” cannot lose an argument. A rule naming instrument, moment, entry and exit can — that is why it is worth having.',
      minutes: 9,
      outcomes: [
        'Convert a hunch into a bet with observable conditions and timestamps.',
        'State in advance what result would prove the rule wrong.',
        'Tell a reproducible system from a mood with indicators attached.',
      ],
      blocks: [
        p(
          'Start with the loss you have not taken. “This stock looks strong, it should bounce” can never be proven wrong — any outcome can be retold as patience or delayed confirmation. That immunity is why it is useless. A system is the opposite: a bet written so precisely that the market can settle it against you, trade by trade, in public numbers. The discomfort of being provably wrong is the value.',
        ),
        h('What makes a bet falsifiable'),
        p(
          'Four ingredients. The trigger must be observable at a stated moment — a daily close, a finished bar — never “when it looks ready”. The action must follow mechanically: instrument, direction, fill moment. The exit must include both exits, wrong-case and right-case, plus any time exit. And the failure condition must be pre-stated: the sample, the cost assumption, the result that makes you abandon rather than edit. Missing one, you have a narrative, not a hypothesis.',
        ),
        formula(
          'The bet statement',
          'Universe + timeframe: liquid watchlist names, daily bars only.',
          'If [observable condition at time T] then [action at next available moment].',
          'Exit if wrong: [invalidation]. Exit if right/time: [target or sessions]. Size: [risk rule].',
          'Fails if [pre-stated sample/result after costs]. No mid-test edits.',
        ),
        example(
          'Vague, then falsifiable',
          'Vague: “Buy strength in leaders, sell if it fails.”',
          'Bet: “Daily close above prior 20-bar high (watchlist only) → buy next open. Exit on close below prior 10-bar low, or after 10 sessions. Risk 0.5% by formula. Fails if 60 out-of-sample trades after costs average below 0R.”',
          'A stranger can run both. Only one can lose honestly.',
        ),
        p(
          'Falsifiability forbids the quiet edits: shrinking the universe to names that worked, moving the decision moment to the close while entering at the earlier open, counting profitable exits and calling stopped ones “not really the system”. Each edit is understandable live and fatal to evidence over time. The bet is written once, dated, and the market grades the original text — the risk sheet’s discipline applied to ideas.',
        ),
        table(
          'Hunch versus bet',
          ['Element', 'Hunch', 'Falsifiable bet'],
          [
            ['Trigger', '“Looks strong”', 'Close above prior 20-bar high'],
            ['Entry', 'When I notice it', 'Next session open'],
            ['Exit if wrong', 'Decide later', 'Close below prior 10-bar low'],
            ['Right/time exit', 'When happy', '10 sessions, whichever first'],
            ['Failure', 'None stated', '60 trades averaging < 0R after costs → abandon'],
          ],
        ),
        p(
          'Individual trades may fail without falsifying the bet, just as one tails landing says little about a coin. What falsifies it is the pre-stated aggregate: enough trades, honestly filled, after the toll, averaging at or below zero. Less flattering than “my read was right”, and far more useful — it tells you when to stop paying tuition to a pattern that never existed.',
        ),
        watchOut(
          'Pronouns are where falsifiability dies',
          '“I’ll buy if it holds” survives every outcome because “holds” bends. Replace pronouns with measurements: holds what level, for how long, judged at which bar, from which completed bars. If a stranger cannot execute your text identically, the rulebook is unfinished — however profitable the retelling feels.',
        ),
        keyIdea('A system is a bet whose losing conditions were written first. If nothing can prove it wrong, nothing can prove it right.'),
        tryIt(
          'Take a current idea from /insights and rewrite it with the template: universe, trigger, entry moment, both exits, size, failure condition.',
        ),
        note(
          'This terminal’s named strategies are written rules of this kind, with parameters and one-line reasons. Treat them as bets to audit, not endorsements: a printed signal says a rule fired; surviving costs and sample size is the work ahead.',
        ),
        ul(
          'Finished-test checklist: instrument set, deciding bar, fill bar, both exits, size rule, failure result.',
          'Any element labelled “judgement” means unfinished. Judgement can be journalled later; it cannot sit inside the trigger.',
        ),
      ],
      takeaways: [
        'A falsifiable bet states universe, trigger, entry moment, both exits, size and a failure condition.',
        'Single losing trades do not falsify a system; the pre-stated aggregate after costs does.',
        'Measurements from completed bars do not bend to outcomes. Pronouns do.',
        'Write it once, dated. Grade the original text, not the retelling.',
      ],
      terms: [
        { term: 'Falsifiable rule', definition: 'Rule with observable conditions and a pre-stated result that would prove it wrong.' },
        { term: 'Universe', definition: 'Exact instrument set the rule may trade, fixed in advance with liquidity and exclusion filters.' },
        { term: 'Trigger moment', definition: 'Specific bar/time at which the deciding condition is computed and known — after which orders may react.' },
        { term: 'Failure condition', definition: 'Pre-stated sample and result, after costs, that ends the rule instead of editing it.' },
      ],
      practice: [
        'Rewrite one vague idea from /insights into the five-part template. Check a stranger could execute it identically.',
        'Date the bet statement atop your /paper journal, failure condition included. No trades count against it before this page exists.',
        'Mark one watchlist name’s would-be trigger and entry moments last week, on paper. Note where judgement tried to enter.',
      ],
      quiz: [
        {
          prompt: 'Which statement is a falsifiable bet?',
          choices: [
            '“This leader looks strong; buy and sell if it fails.”',
            '“Accumulate weakness because quality always recovers.”',
            '“Buy the close above the prior 20-bar high at the next open; exit below the prior 10-bar low or after 10 sessions; abandon if 60 trades average below 0R after costs.”',
            '“Take profit when the chart looks tired.”',
          ],
          answer: 2,
          why: 'Only this one names observable trigger, entry moment, both exits and a graded failure result a stranger could reproduce.',
        },
        {
          prompt: 'A system loses its first three trades. Under its bet statement:',
          choices: [
            'The bet is falsified; abandon immediately',
            'Widen the trigger until those trades become wins',
            'Drop the losers from the record',
            'Nothing is falsified yet; the pre-stated aggregate after costs governs',
          ],
          answer: 3,
          why: 'Systems claim things about distributions, not single trades. Falsification happens at the pre-stated sample result, not after an unlucky trio.',
        },
        {
          prompt: 'Your rule says “buy if it holds support”, and a second person cannot reproduce your trades. The defect:',
          choices: [
            '“Holds” is unmeasured — no level, duration or deciding bar specified',
            'The timeframe is daily',
            'Size is too small',
            'Costs were included',
          ],
          answer: 0,
          why: 'Adjective triggers bend to fit outcomes. Specify a level from completed bars and a deciding moment.',
        },
      ],
    },
    {
      slug: 'hypothesis-and-rules',
      title: 'The rulebook: entry, exit, size, cooldown',
      strap: 'Write exits and size before entries, filters and cooldowns before enthusiasm. A tired stranger should execute it identically.',
      minutes: 11,
      outcomes: [
        'Write a rulebook: entry, wrong-exit, right/time exit, sizing, filters, cooldown.',
        'Fix risk before evaluating opportunity, in that written order.',
        'Treat post-loss behaviour — re-entry bans, stand-downs — as system rules, not willpower.',
      ],
      blocks: [
        p(
          'A bet statement becomes usable when expanded into a rulebook a tired person can execute on a bad morning. Write exits and size first — the parts that cost money — then the entry, then filters and cooldowns. Entry-first drafts spend the rest of the document apologising with discretionary exits, and discretion under stress is where rulebooks get renegotiated.',
        ),
        h('The sections and their non-negotiables'),
        p(
          'Entry needs universe, observable condition, deciding bar, fill moment and a numeric gap-skip limit. Exit needs the invalidation measurement, the profit-or-time exit, and honest gap behaviour (“the auction decides; the journal records the R taken”). Sizing is imported whole from your risk sheet. Cooldowns are mechanics, not advice: after a stop-out, a symbol ban for set sessions; after the daily limit, stand down; re-entry only on a fresh trigger.',
        ),
        example(
          'A complete small rulebook: 20-day breakout',
          'Universe: liquid watchlist names, daily bars. No entries on results day or after recent circuit locks.',
          'Entry: close above prior 20-bar high → buy next open. If open is >1% above signalling close, skip: the gap already paid the edge away.',
          'Wrong-exit: close below prior 10-bar low → exit next open. Time exit: after 10 sessions regardless.',
          'Size: 0.5% risk by formula, rounded down. Max heat 3%, max 3 open positions.',
          'Cooldown: stop-out bans that symbol 5 sessions. Two system losses in a day → no new entries that day.',
        ),
        p(
          'Two clauses earn their keep. The gap-skip (“>1% past the signal, do not chase”) is a filter as a number, so excitement cannot redefine “too far” at 9:16. The cooldowns convert the psychology chapter into mechanics: immediate re-entry in a stopped-out name is usually revenge or regret in a research costume. Five sessions costs little if the pattern is real.',
        ),
        table(
          ['Section', 'Must specify', 'Common omission'],
          [
            ['Entry', 'Universe, condition, deciding bar, fill moment, gap-skip limit', 'Entering on the signalling bar itself'],
            ['Exit if wrong', 'Invalidation measurement, deciding bar, gap behaviour', '“Exit if it weakens”'],
            ['Right/time exit', 'Target or time rule, whichever first', 'No time exit; losers become holdings'],
            ['Sizing', 'Rupees risked, formula, rounding, heat ceiling, position cap', 'Fixed quantity regardless of stop distance'],
            ['Filters + cooldown', 'Event/liquidity exclusions; symbol bans, daily stand-down', 'Trading every print; instant revenge re-entry'],
          ],
        ),
        steps(
          'Draft in this order',
          'Invalidation exit and deciding bar.',
          'Right-exit or time exit.',
          'Sizing imported from the risk sheet — no new numbers invented here.',
          'Entry condition, deciding bar, fill moment, numeric gap-skip.',
          'Filters and cooldowns.',
          'Failure condition and version date. Freeze before any test.',
        ),
        formula(
          'The sizing line',
          'Quantity = (Account × risk %) ÷ (entry reference − invalidation reference), rounded down',
          'References fixed at the deciding bar. Zero after rounding, or beyond heat budget, means no trade.',
        ),
        p(
          'Version discipline closes it: date the rulebook, keep superseded versions, and never edit a running test — proposed improvements become the next version’s draft, tested separately. This feels bureaucratic until it saves you: the week the rule “stopped working” was the week you silently changed the fill moment, and frozen versions proved it in two minutes.',
        ),
        watchOut(
          'Discretion belongs in drafts, not executions',
          '“Use judgement on marginal signals” is a hole exactly where stress pours in. Either measure the margin — a numeric threshold at the deciding bar — or accept marginal trades inside the bet and let the failure condition judge them. Unmeasured judgement makes results unrepeatable, the one thing a system may not be.',
        ),
        keyIdea('Exits and size first, entry second, fences always. Finished means a tired stranger executes it identically.'),
        tryIt(
          'Draft exits and sizing before the entry. If the exits feel too expensive, that feeling is data: the entry has not earned them yet.',
        ),
        note(
          'Levels in examples are teaching constructions, not recommendations. The transferable skill is the section order and numeric fences, applied to a rule you write and test untouched.',
        ),
      ],
      takeaways: [
        'Exits and sizing before entries; entries earn the right to risk the plan.',
        'Every section needs measurements: deciding bar, fill moment, gap-skip number, named filters.',
        'Cooldowns are system rules — symbol bans and daily stand-downs — not willpower.',
        'Freeze and date versions. Results belong to the version that ran.',
      ],
      terms: [
        { term: 'Rulebook', definition: 'Complete written system: entry, exits, sizing, filters, cooldowns, failure condition, version date.' },
        { term: 'Deciding bar', definition: 'Finished bar at whose close a condition is judged, after which orders may react.' },
        { term: 'Gap-skip limit', definition: 'Numeric maximum signal-to-fill distance beyond which the trade is skipped, not chased.' },
        { term: 'Cooldown', definition: 'Pre-written stand-down after stop-outs or loss limits, forbidding specified re-entries.' },
      ],
      practice: [
        'Draft all six sections for one /insights idea, in steps order — entry late among the core sections.',
        'Import risk-sheet numbers into sizing verbatim: rupees, heat ceiling, position cap as figures.',
        'Run the rulebook untouched in /paper for the next five signals — including honest “no signal” logs when nothing fires.',
      ],
      quiz: [
        {
          prompt:
            'A draft reads: “Buy breakouts in strong names; exit when momentum fades; size as feels right.” Missing, in order:',
          choices: [
            'Measured exits and formula sizing, then deciding bars/fill moments, filters and cooldowns',
            'Nothing — feel-based sizing keeps exits flexible',
            'Only a profit target',
            'An index forecast',
          ],
          answer: 0,
          why: 'Exits and sizing come first with measurements, then entry mechanics, then fences. The draft has narratives where the plan should be.',
        },
        {
          prompt:
            'Signal at today’s close; tomorrow opens 2.5% higher, beyond your written 1% gap-skip. Rulebook answer:',
          choices: [
            'Buy anyway — gaps confirm strength',
            'Buy double to catch up',
            'Skip: the gap paid the expected edge overnight, and chasing writes a new untested bet',
            'Move the stop to breakeven to make the chase safe',
          ],
          answer: 2,
          why: 'A numeric gap-skip is a pre-written filter. Entering beyond it changes stop distance and expectancy — a different bet from the one tested.',
        },
        {
          prompt:
            'Mid-test you edit the exit rule “just for this month”. That month’s results now belong to:',
          choices: [
            'The original system — the entry rule is unchanged',
            'No version, since tests may not change',
            'Whichever version the final balance flatters',
            'A successor version that must be tested separately; the running test can no longer grade the original bet',
          ],
          answer: 3,
          why: 'Edits create new drafts requiring their own tests. Editing a running test destroys evidence for both versions.',
        },
      ],
    },
    {
      slug: 'the-terminal',
      title: 'Reading a strategy signal on this terminal',
      strap: 'Direction, strength, reason, price, time — five fields, several limits. A signal is a rule firing on candles, not an analyst changing their mind.',
      minutes: 10,
      outcomes: [
        'Read a signal card field by field: strategy, direction, strength, reason, price, time.',
        'Explain what strength 55–70 does and does not mean here.',
        'Treat an empty feed honestly: no rule fired on available data is not a verdict.',
      ],
      blocks: [
        p(
          'The dashboard and stock pages greet you with small confident cards: symbol, BUY or SELL, a strength bar, a one-line reason, a price, a time. Each is output from one of eight written rules here — MA cross to Donchian breakout — evaluated over candles the engine could see. Reading well means separating measurement from scoring convention from everything the card cannot know: your events, liquidity, heat and stop.',
        ),
        table(
          'Signal card fields — and their limits',
          ['Field', 'What it is', 'Limit'],
          [
            ['Strategy', 'Which of the eight rules fired', 'Names the rule, not its after-cost profitability'],
            ['Direction', 'BUY/SELL as the rule defines it', 'Not your order: no size, stop or portfolio context'],
            ['Strength', 'Per-strategy score from a base ≈55–65, adjusted by recent move/volatility', 'Not a probability — 65 is not a 65% win chance'],
            ['Reason', 'Template line naming the fired condition', 'Silent on news, results, liquidity, your other positions'],
            ['Price + time', 'Signal candle’s price and firing time', 'Price may have moved since; check the current quote'],
          ],
        ),
        p(
          'Strength invites misreading as probability, so be exact: on this terminal it starts from a per-strategy base — mid-50s for an MA cross, around 60 for a band breakout, mid-60s for Supertrend flips and Donchian breaks — nudged by move size and volatility, clamped 5–99. Two strategies print similar numbers for unrelated reasons; the same strategy prints similar numbers on future losses. Read it as “how clearly did this trigger register”, never “how likely is profit”. The latter claim requires a measured record this card does not carry.',
        ),
        example(
          'Strong card, moved price',
          'Donchian BUY, strength 68, “close above 20-bar high”, ₹412 at 10:42.',
          'At 10:47 last price is ₹406, spread widened after results flow.',
          'The card is unchanged and correct about its rule. The trade available now is not the trade it describes.',
          'Audit current price, spread and events before acting — the card knows none of them.',
        ),
        p(
          'The reason line is admirably specific about candle arithmetic and silent about everything else: tomorrow’s results, your full heat ceiling, four correlated BUYs this morning, a stop beyond a circuit zone. That silence is the boundary of a rule run on bars, not a flaw to forgive. You supply the missing context — risk sheet, liquidity checks, event calendar — and keep the card as input, not instruction.',
        ),
        ul(
          'Trend family (MA cross, Supertrend, Donchian, Bollinger breakout): wins when moves persist, whipsaws in ranges.',
          'Reversal family (RSI rebound, Stochastic timing, VWAP reclaim): wins when extremes snap back, bleeds when trends merely pause.',
          'Eight BUY cards from one family on a trend day are one opinion repeated — driver overlap in signal form, not eight confirmations.',
          'Per-instrument cooldowns mean missing repeat cards are partly mechanics, not fading conviction.',
        ),
        steps(
          'Thirty-second signal audit',
          'Strategy and family? Trend-following or mean-reversion?',
          'Reason literally — which finished bar, which timeframe?',
          'Current price/spread versus card price/time: how far has it moved?',
          'Events (results, actions, circuits) and your heat/driver budget?',
          'Decide by rulebook and risk sheet. The card is an input or it is nothing.',
        ),
        watchOut(
          'An empty feed describes data and rules, not value',
          '“Waiting for signals” or “No signals yet” means no enabled rule matched on available candles — quiet session, snapshot feed, or simply nothing to say. It is neither bearish nor bullish, and not an instruction to wait for one. If prices look stale, log “no signal on available data” and postpone the decision.',
        ),
        keyIdea('A signal says: this rule, on these candles, fired. Strength grades trigger clarity, never profit probability.'),
        tryIt(
          'On /algorithms, take the strongest recent card for any strategy and run the five-step audit. Write which step, if any, kills the trade.',
        ),
        note(
          'On snapshot or static deployments, shown strategies may be published defaults and past signals while switches are read-only. A default parameter is still a parameter; past signals are still a record to grade, not a live promise.',
        ),
      ],
      takeaways: [
        'A card reports strategy, direction, strength, reason, price and time — a rule firing on visible candles.',
        'Strength here is a per-strategy score adjusted by the move — clarity of trigger, not win probability.',
        'Reasons are silent on news, liquidity, events and portfolio heat. You supply that context.',
        'Same-family signal clusters are one opinion repeated. Empty feeds mean no rule fired on available data.',
      ],
      terms: [
        { term: 'Signal', definition: 'Written rule output when its condition matched: direction, strategy, strength, reason, price, time.' },
        { term: 'Strength score', definition: 'Here, a per-strategy score from ≈55–65 bases adjusted by move/volatility — trigger clarity, not probability.' },
        { term: 'Trend-following family', definition: 'MA cross, Supertrend, Donchian, band breakout: position with persistent moves, whipsaw in ranges.' },
        { term: 'Mean-reversion family', definition: 'RSI rebound, Stochastic timing, VWAP reclaim: position against extremes, bleed when trends pause.' },
      ],
      practice: [
        'On /insights, audit the latest signal shown: current price versus card price, family, events, heat. Write the verdict.',
        'On a stock page, record shown-signals versus empty-feed honestly, checking feed freshness before judging.',
        'In /paper, log one signal deliberately refused for heat, events or spread. Refusals are decisions — journal them.',
      ],
      quiz: [
        {
          prompt:
            'Card: BUY, strength 68/100, “close above 20-bar high”. Strength most honestly means:',
          choices: [
            'A 68% chance of profit',
            '68 of the last 100 such signals won',
            'The trigger registered strongly by this strategy’s scoring convention (base near 64, adjusted by the move)',
            'An exchange quality rating',
          ],
          answer: 2,
          why: 'Strength is a per-strategy score nudged by move and volatility. It grades trigger clarity, not measured win probability.',
        },
        {
          prompt:
            'Five trend-following strategies print BUY on one trending morning. As evidence for your next trade:',
          choices: [
            'Five independent confirmations — size may rise fivefold',
            'Mostly one correlated opinion, the trend family agreeing with itself; heat rules still bind',
            'Permanent proof the range regime ended',
            'A reason to ignore stops today',
          ],
          answer: 1,
          why: 'Same-family agreement is driver overlap in signal form. The risk sheet counts the account-level bet, not the number of cards.',
        },
        {
          prompt:
            'A stock page shows “No signals yet” on a quiet, snapshot-like feed. Honest journal entry:',
          choices: [
            'Bearish — avoided correctly',
            'The engine guarantees a signal by noon',
            'The stock was delisted by the engine',
            'No enabled rule fired on available candles; data may be stale, so no decision taken',
          ],
          answer: 3,
          why: 'Empty means unmatched rules or limited data. Log the limitation and postpone rather than converting silence into a verdict.',
        },
      ],
    },
    {
      slug: 'backtests-lie',
      title: 'How backtests lie: four named ways',
      strap: 'A frozen rule on old data is a fair question. The lies enter through look-ahead, survivors, overfitting and snooping — all checkable.',
      minutes: 11,
      outcomes: [
        'Spot look-ahead, survivorship, overfitting and data-snooping in any backtest.',
        'Audit with five questions: timing, universe, trials, costs, freezing.',
        'Judge a frozen rule once on untouched later data instead of retuning.',
      ],
      blocks: [
        p(
          'A backtest asks a fair question: what would this frozen rule have done, at these fills, on printed data? The dishonesty lives before the run — in how the rule was chosen, which instruments survived into the sample, and whether the test used numbers nobody had at the decision moment. Four named modes cause most of the damage. Learn them and most performance curves — especially your own — lose their hypnotic power.',
        ),
        table(
          'Lie, mechanism, antidote',
          ['Failure mode', 'How it works', 'Antidote'],
          [
            ['Look-ahead', 'Test uses numbers unavailable at decision time', 'Every input timestamped before its fill moment'],
            ['Survivorship', 'Only today’s survivors tested; failures deleted', 'Include delisted names, or disclose the flattery'],
            ['Overfitting / curve-fitting', 'Parameters bent until past accidents look like law', 'Demand broad plateaus; perturb settings'],
            ['Data-snooping', 'Many rules tried, best published, failures deleted', 'Count trials; judge the winner against search size'],
          ],
        ),
        p(
          'Look-ahead is the easiest audit. Buying at the open filtered by that day’s close uses the future as input: both numbers are real prints, the logic is still fraud by calendar. Smarter clothes include revised-versus-original fundamentals, today’s index membership applied to yesterday, adjustments knowing outcomes. The question never changes: at the fill moment, could a trader have known this number, in this form? If not, the test measured clairvoyance.',
        ),
        example(
          'Look-ahead, small and fatal',
          'Rule: “Buy at the open when today closes in the top 10% of today’s range.”',
          'Backtest version filters and fills at the open: beautiful.',
          'Tradable version knows the filter at the close; earliest fill is next open — a different trade.',
          'Both numbers existed that day. The order of time is the entire difference.',
        ),
        p(
          'Survivorship deletes the dead quietly. Today’s index members exclude bankruptcies, distress takeovers and slow fades — the trades that would have stopped a strategy out and taught it humility. A survivors-only test overstates returns and understates the left tail. If your data cannot resurrect failures, label the result “survivors-only, flattered by construction” and shrink confidence accordingly.',
        ),
        p(
          'Overfitting and snooping share a search process. Curve-fitting bends lengths and thresholds until the curve smooths into desire, memorising accidents. Snooping widens the search until some combination’s luck looks like law. Feel the arithmetic: 100 useless rules at a loose 5% pass standard yield about five false “discoveries” — and the published best is almost certainly one of them. The cure is counting trials and setting the winner’s bar by search size, not by its own curve.',
        ),
        bars(
          'False passes expected among useless rules (5% standard)',
          [
            { label: '10 rules tried', value: 1, display: '≈0–1', tone: 'neutral' },
            { label: '100 rules tried', value: 5, display: '≈5', tone: 'amber' },
            { label: '1,000 rules tried', value: 50, display: '≈50', tone: 'down' },
          ],
          'false passes',
        ),
        steps(
          'The five-question audit',
          'Timing: was every input knowable before the fill, in the form used?',
          'Universe: are failures/delistings included — or is their absence disclosed?',
          'Trials: how many rules and settings were tried before this result was picked?',
          'Costs: are spread, slippage and charges inside the fills, realistically?',
          'Frozen rule: edited after seeing results? Then it is a new bet needing a new test.',
        ),
        p(
          'Then one habit rescues honest research: freeze the rule on one period, judge it once on a reserved later period — out-of-sample — and believe its dullness in proportion to its size. A rule that shines in-sample and survives untouched may merit paper testing. One needing the test period edited into a second tuning set has already answered.',
        ),
        watchOut(
          'A suspiciously smooth curve indicts itself',
          'Real records are jagged: losing streaks, flat months, drawdowns shared with the index. Glide-path curves usually mean parameters were fitted to remove the jaggedness — fitted to accidents. Demand the worst peak-to-trough fall and losing streaks inside the record before admiring the slope.',
        ),
        keyIdea('Audit timing, universe, trials, costs, freezing. Five unknowns means no result yet — only a claim.'),
        tryIt(
          'Take any performance claim from /paper or elsewhere. Write the five audit answers beside it; every “unknown” is a lie still at large.',
        ),
        note(
          'Short windows and snapshot data here can show few or no trades; that is an insufficient test, not a clean one. Log “not enough data to audit” rather than “no problems found”.',
        ),
      ],
      takeaways: [
        'Look-ahead spends tomorrow’s numbers today. Survivorship deletes the dead. Both flatter silently.',
        'Overfitting fits accidents; snooping searches until luck looks like law. Count the trials.',
        'Freeze, then judge once out-of-sample. Dull untouched data outweighs brilliant tuned data.',
        'Unknown audit answers mean the claim is ungraded — say so.',
      ],
      terms: [
        { term: 'Look-ahead bias', definition: 'Using test information unknowable at decision time, e.g. filtering an open fill by that day’s close.' },
        { term: 'Survivorship bias', definition: 'Testing only today’s survivors, deleting failures a real trader would have held.' },
        { term: 'Overfitting', definition: 'Tuning parameters until a rule memorises sample accidents a new period will not repeat.' },
        { term: 'Data-snooping', definition: 'Trying many rules and reporting the best, presenting chance winners as discovered edges.' },
      ],
      practice: [
        'Run the five-question audit on one record visible from /paper. Mark unknowns honestly.',
        'For one watchlist idea, list its likely look-ahead temptation, survivor universe and trial count if tested naively.',
        'Date your reserved out-of-sample period (dates + instrument set) in the notebook before any tuning.',
      ],
      quiz: [
        {
          prompt:
            'A test buys at 9:15 filtered by that same day’s closing range. The named defect:',
          choices: [
            'Survivorship bias',
            'Look-ahead — the open could not know the close',
            'Conservative costs',
            'Appropriate fitting',
          ],
          answer: 1,
          why: 'Order of time is wrong. The tradable version fills next open after the close is known — a different trade with different prices.',
        },
        {
          prompt:
            'You test 200 useless rules at a 5% by-luck pass standard and publish the best. Expected false passes by chance:',
          choices: ['None — useless rules cannot pass', 'Exactly 1: the published one', 'About 10', 'All 200'],
          answer: 2,
          why: '5% of 200 ≈ 10. The winner must clear a bar set by search size, not merely look good alone.',
        },
        {
          prompt:
            'A five-year test uses only today’s index members; several failed or were removed meanwhile. Honest label:',
          choices: [
            'Clean and conservative',
            'Invalid only if costs were included',
            'Proof removed names never mattered',
            'Survivors-only, flattered by construction — shrink confidence or repair the universe',
          ],
          answer: 3,
          why: 'Deleting failures removes the lived left tail. Disclose the bias and discount the result accordingly.',
        },
      ],
    },
    {
      slug: 'costs',
      title: 'Costs: the toll decides more trades than indicators do',
      strap: 'Brokerage, statutory charges, spread, slippage, impact and opportunity cost are charged on every plan. Expectancy after the toll is the only expectancy.',
      minutes: 11,
      outcomes: [
        'List round-trip toll components without assuming any current fee rate.',
        'Compute expectancy before/after cost and the break-even win rate.',
        'Spot strategies whose whole edge is thinner than their toll.',
      ],
      blocks: [
        p(
          'Every idea arrives with an invisible partner paid first. The partner is not your broker alone: crossing the spread, slipping past your aimed price, pushing the book with your size, plus brokerage and statutory charges — each takes a cut on winners and losers alike. A signal making a few ticks per trade, firing all day, is often not a strategy but a machine for paying the toll with extra steps. The expectancy formula catches it before the account does.',
        ),
        table(
          'The toll, component by component — measure yours, memorise none',
          ['Component', 'What it is', 'Why it hides'],
          [
            ['Brokerage', 'Your broker’s charge under your plan', 'Plan-dependent and changeable; no lesson-rate survives contact'],
            ['Statutory charges (incl. STT where applicable)', 'Government/exchange-linked lines on the contract note', 'Applicability and rates change by law/segment — check the current schedule'],
            ['Spread', 'Bid–ask gap paid when crossing for an immediate fill', 'Feels like “the price”, so never invoices as a cost'],
            ['Slippage', 'Fill worse than aimed: speed, gaps, signal delay', 'Recorded as a worse trade, not a fee'],
            ['Market impact', 'Your size walking the book, worsening average fill', 'Grows with quantity; small tests assume it away'],
            ['Opportunity cost', 'Unfilled limits, capital locked inertly, better trades skipped', 'Never appears in a ledger — ledgers flatter busy rules'],
          ],
        ),
        p(
          'This chapter quotes no current rates, deliberately. Brokerage depends on your plan; statutory charges on segment and year’s law; both change. A memorised percentage prepares confident error on a contract note. The transferable habit: extract your actual all-in cost per round trip at your typical size from your schedule/notes, and carry that measured number into the formula. Until then, admired backtests are priced in a currency you do not use.',
        ),
        formula(
          'Expectancy per trade, after costs',
          'Expectancy = (Win % × Avg win) − (Loss % × Avg loss) − Avg cost per round trip',
          'Break-even win rate solves p × Avg win = (1 − p) × Avg loss (+ cost, in the after-cost version below).',
        ),
        example(
          'Positive gross, negative business — illustrative toll, not a fee quote',
          '100 trades, win rate 45%, avg win ₹1,200, avg loss ₹800, toll ₹150/round trip (measure your own).',
          'Gross: 0.45×1,200 − 0.55×800 = 540 − 440 = +₹100/trade.',
          'Net: ₹100 − ₹150 = −₹50/trade → −₹5,000 over 100 trades.',
          'Break-even after toll: 2,000p − 800 = 150 → p = 47.5%. Rule has 45%.',
        ),
        p(
          'Read it twice: gross positive, indicator “worked”, strategy paid its edge to spread, fills and charges — then kept paying. Frequency is the multiplier: a trivial-looking tick per trade becomes the business model at forty trades a week. This terminal’s paper broker adds deliberate slippage for the same reason. If a rule needs tolls politely fictional — doubled-cost reruns belong to the next chapter — there is no model, only a toll measurement mistaken for skill.',
        ),
        bars(
          'Net expectancy/trade as toll grows (same trades)',
          [
            { label: 'Toll ₹0', value: 100, display: '+₹100', tone: 'up' },
            { label: 'Toll ₹50', value: 50, display: '+₹50', tone: 'neutral' },
            { label: 'Toll ₹150', value: 50, display: '−₹50', tone: 'down' },
            { label: 'Toll ₹250', value: 150, display: '−₹150', tone: 'down' },
          ],
          '₹ per trade',
        ),
        p(
          'Opportunity cost closes the list because it feels like virtue. The limit two ticks away that never filled while price ran cost the move — rightly excluded from win rate, since you never owned the risk. Capital parked weeks in a going-nowhere position cost the trades it could have funded. None enters expectancy; all belongs in the weekly review beside tolls paid and tolls dodged by standing aside. Positive expectancy, spent on the worst use of your account’s time, is still a bad business.',
        ),
        watchOut(
          'If the edge is thinner than the toll, the edge is the toll',
          'Run admired results through the formula at your measured, unflattering cost and real size. Sign flips need no further research programme. Costs-off backtests are diagnostics, never reports.',
        ),
        keyIdea('Expectancy after costs is the only expectancy. Measure your toll; let the sign decide.'),
        tryIt(
          'From your last ten /paper round trips, estimate gross result and terminal toll, then net expectancy per trade. Write both numbers.',
        ),
        note(
          'Empty cost displays or charge-free paper ledgers mean the toll is unpriced — paper also omits live taxes and real schedules. “No costs shown” is missing data, not zero. Learn with illustrative tolls; decide with your broker’s current schedule.',
        ),
      ],
      takeaways: [
        'Toll = brokerage + statutory charges where applicable + spread + slippage + impact + opportunity cost.',
        'Measure your all-in round-trip cost from your own notes/schedule. Memorise no lesson rates.',
        'Expectancy = win%×avg win − loss%×avg loss − avg cost. +₹100 gross with ₹150 toll loses ₹50/trade.',
        'The toll raises break-even win rate (here to 47.5%) and frequency multiplies it into the business model.',
      ],
      terms: [
        { term: 'Net expectancy', definition: 'Average profit/trade after all costs: win%×avg win − loss%×avg loss − avg round-trip cost.' },
        { term: 'Slippage', definition: 'Gap between aimed price and fill, from spread, speed, gaps and signal delay.' },
        { term: 'Market impact', definition: 'Your order size worsening your average fill by consuming the book’s best prices.' },
        { term: 'Opportunity cost', definition: 'Foregone profit: unfilled limits, capital locked inertly, better trades not taken.' },
      ],
      practice: [
        'Recompute the worked example, then with a ₹250 toll. Note break-even win rates both ways.',
        'Tally recent /paper round trips: gross, visible toll, net expectancy/trade. Label unpriced items missing, not zero.',
        'Write your toll checklist with blanks for your broker’s current schedule values — none from memory.',
      ],
      quiz: [
        {
          prompt:
            'Win rate 45%, avg win ₹1,200, avg loss ₹800, toll ₹150/trade. Net expectancy:',
          choices: [
            '+₹100 — costs sit outside expectancy',
            '−₹50: gross is +₹100 (540 − 440), minus ₹150 toll',
            '+₹540 — the win contribution alone',
            'Unknowable without a streak',
          ],
          answer: 1,
          why: '0.45×1,200 − 0.55×800 = +₹100 gross; minus ₹150 = −₹50/trade, −₹5,000 over 100 trades.',
        },
        {
          prompt:
            'Same wins/losses: win rate that breaks even after the ₹150 toll?',
          choices: ['40%', '45%', '55%', '47.5%'],
          answer: 3,
          why: '2,000p − 800 = 150 gives p = 47.5%. The toll lifts the bar above the 40% gross break-even.',
        },
        {
          prompt:
            'A lovely backtest curve has slippage and charges off “for clarity”. Correct use:',
          choices: [
            'Diagnosis only; rerun with measured tolls at real size before believing expectancy',
            'Report it — costs are minor',
            'Proof of robustness',
            'A case for higher frequency',
          ],
          answer: 0,
          why: 'Costs off edits out the toll-collector. Expectancy exists only after spread, slippage, impact and charges at your size.',
        },
      ],
    },
    {
      slug: 'robustness',
      title: 'Robustness: plateaus, samples and bad weather',
      strap: 'A real edge survives neighbouring parameters, later data, other regimes and doubled costs. A lone spike was where luck was standing.',
      minutes: 11,
      outcomes: [
        'Judge results by parameter plateaus, not single best settings.',
        'Use √n intuition: uncertainty falls with sample size, slowly.',
        'Stress regimes, delayed fills and doubled costs before trusting a rule.',
      ],
      blocks: [
        p(
          'Suppose a rule works only at RSI 14, never 13 or 15; only in one rising year; only with free instant fills. Edge, or the exact coordinates where luck stood during the search? Robustness testing tells them apart with neighbouring parameters, untouched later data, and hostile conditions run on purpose — before paper money, let alone real, is involved.',
        ),
        h('Sample size: how much does the average wobble?'),
        p(
          'Twenty trades is a rumour with decimals. The wobble measure is the standard error: standard deviation of trade results divided by √n. Quadruple trades, halve wobble — precision improves with the square root, painfully slowly. No magic count proves a rule. There is only the duty to know your uncertainty width, and to ban the word “proven” while it exceeds the effect claimed.',
        ),
        formula(
          'Standard error of the mean',
          'SE ≈ sd of trade results ÷ √n',
          'sd ≈ 1R: n=25 → 0.20R; n=100 → 0.10R; n=400 → 0.05R.',
          'Quadruple n, halve uncertainty. No n makes a zero edge positive.',
        ),
        example(
          'Same average, different evidence',
          'Rule A: +0.20R over 25 trades (sd≈1R). SE≈0.20R — zero is well within plausible luck.',
          'Rule B: +0.20R over 400 trades. SE≈0.05R — zero is a long way away.',
          'Identical expectancy print, completely different evidence. n is part of the result.',
        ),
        p(
          'Perturbation is the second instrument: nudge each parameter ±20% singly — 20 becomes 16/24, threshold 70 becomes 65/75 — and record net expectancy for every neighbour. A plateau of mild positives taps something structural. A lone spike amid negatives memorised accidents. Prefer the lower plateau: live settings drift and markets move the laboratory knobs for you, daily.',
        ),
        bars(
          'Plateau versus spike (net expectancy, illustrative)',
          [
            { label: 'Base 20/50', value: 18, display: '+0.18R', tone: 'up' },
            { label: '15/50', value: 12, display: '+0.12R', tone: 'up' },
            { label: '25/50', value: 14, display: '+0.14R', tone: 'up' },
            { label: '20/40', value: 15, display: '+0.15R', tone: 'neutral' },
            { label: 'Tuned spike', value: 35, display: '+0.35R here, ≤0R next door', tone: 'down' },
          ],
          'R/trade ×100',
        ),
        steps(
          'The robustness battery',
          'Split by time: freeze part one, judge once on untouched part two.',
          'Perturb each parameter ±20% singly. Demand a plateau.',
          'Split by regime: rising/falling/flat index; calm vs violent months.',
          'Double the toll and rerun. Expectancy must survive.',
          'Delay every fill one bar and rerun.',
          'Remove the best five trades. If it dies, it was five trades in a trench coat.',
        ),
        p(
          'Regimes matter because markets change the game unannounced. A trend rule tested only in a trending year measured weather; a reversion rule tested only in ranges did the mirror. You need no perfect taxonomy — rising, falling, sideways; calm versus violent — just the look. A rule bleeding in one common regime may earn a regime filter, but that filter is a new claim with its own frozen test, not a footnote excusing failure.',
        ),
        table(
          'Reading robustness patterns',
          ['Pattern', 'Meaning', 'Action'],
          [
            ['Plateau + dull out-of-sample + survives 2× costs', 'Candidate edge', 'Proceed to the paper protocol'],
            ['Single spike, negative neighbours', 'Fitted accident', 'Discard or rebuild sturdier'],
            ['Strong in-sample, ≈0 out-of-sample', 'Sample luck', 'Abandon; never retune on the test set'],
            ['Dies without best five trades', 'Outlier-funded', 'Unproven until sample grows'],
          ],
        ),
        watchOut(
          'Insufficient data’s verdict is “unknown”',
          'Three signals, a five-session window or an empty curve have not acquitted your rule; the court never convened. Write “sample too small to judge (n = …)” and extend the test. “It worked in the backtest”, over an uncounted sample, is the costliest sentence in trading.',
        ),
        keyIdea('Demand plateaus, untouched data, regime and doubled-cost survival. The spike failing its neighbours was luck’s parking spot.'),
        tryIt(
          'Choose one /algorithms strategy. Write base settings, ±20% neighbours, regime splits and cost/delay reruns. Date the plan before running anything.',
        ),
        note(
          'Parameters shown here may be defaults with short, snapshot-based histories. Use them to practise plateau/regime reading — not to certify edges. Empty is unknown: not zero, not proven.',
        ),
      ],
      takeaways: [
        'SE ≈ sd ÷ √n: 25 trades wobble ≈2× more than 100, ≈4× more than 400.',
        'Prefer positive plateaus over lone tuned spikes.',
        'Freeze, judge once out-of-sample; dull large samples outweigh brilliant small ones.',
        'Stress regimes, doubled costs, delayed fills, best-trade removal. Small n means unknown.',
      ],
      terms: [
        { term: 'Out-of-sample test', definition: 'Frozen rule run once on a later period never used for tuning.' },
        { term: 'Parameter plateau', definition: 'Neighbouring settings all yielding similar positives — structural effect, not a fitted spike.' },
        { term: 'Standard error', definition: 'sd of trade results ÷ √n; the wobble around an estimated average.' },
        { term: 'Regime', definition: 'Market condition (trend up/down, flat, calm/violent) across which behaviour may differ.' },
      ],
      practice: [
        'Write the full robustness battery for one /algorithms strategy, dated, before running it.',
        'Count trades behind one /paper record you would cite; note the √n wobble beside the count.',
        'Define your untouched out-of-sample period for one watchlist idea now — dates and instruments, pre-tuning.',
      ],
      quiz: [
        {
          prompt:
            'sd ≈ 1R. Sample grows 25 → 100 trades. Standard error:',
          choices: [
            'Falls 0.20R → 0.05R',
            'Falls 0.20R → 0.10R (√25=5 to √100=10)',
            'Unchanged — the average is the same',
            'Doubles with more noise',
          ],
          answer: 1,
          why: 'SE ≈ 1÷√n: 0.20R at n=25, 0.10R at n=100. Quadrupling trades halves wobble.',
        },
        {
          prompt:
            'One setting gives +0.35R/trade; every neighbour ≤0R. Reading:',
          choices: [
            'A precise optimum — trade only the spike',
            'Neighbours were miscomputed',
            'Costs should be ignored',
            'A fitted-accident candidate; prefer a lower plateau',
          ],
          answer: 3,
          why: 'Live settings drift. A lone spike memorised the sample; plateaus suggest structure worth paper testing.',
        },
        {
          prompt:
            'Tuning years average +0.18R; a large untouched later period averages +0.01R. Conclusion:',
          choices: [
            'Retune on the later period until it agrees',
            'Report the tuning years — prettier',
            'The frozen bet largely failed out-of-sample; at best unproven, returning to research as a new version',
            'N does not matter when some average is positive',
          ],
          answer: 2,
          why: 'Out-of-sample judges; retuning on it converts test into training and restarts the dishonesty.',
        },
      ],
    },
    {
      slug: 'paper-is-the-test',
      title: 'Paper trading is the first honest test',
      strap: 'Backtests assume obedience. Untouched, journalled paper is where a rule meets fills, delays — and you.',
      minutes: 10,
      outcomes: [
        'State what a hands-off paper run proves and structurally cannot.',
        'Pre-register protocol: sample goal, frozen rules, no-edit logging.',
        'Investigate backtest-to-paper divergence in the right order.',
      ],
      blocks: [
        p(
          'Every rule eventually hands from spreadsheet to session. Paper trading is that handover, and its honesty depends on execution: a tinkered-with paper account — stops widened after losses, favourites upgraded — is a backtest with worse bookkeeping. Run untouched at written size, deviations logged as obedience failures, paper becomes the first test where fills, timing and the operator all vote.',
        ),
        steps(
          'Paper protocol, written before trade one',
          'Freeze the rulebook version; failure condition atop the journal.',
          'Sample goal in advance: trade count and/or weeks — whichever finishes later.',
          'Real risk sheet, in paper rupees: same %, heat ceiling, daily limits.',
          'No mid-run edits. Improvements go to a dated next-version list.',
          'Log every signal: taken, skipped-by-clause, or missed-with-cause.',
          'Judge only at the pre-set sample end, in R after simulated toll.',
        ),
        p(
          '“Run it a month” proves little when quiet systems fire four times and busy ones forty. State trades and time together — 25 trades or 8 weeks, whichever later — so calm cannot masquerade as a verdict. Equally, forty trades in one trending month tested one weather thoroughly and others not at all. A finished protocol expects dull stretches and a losing stretch; absent those, the honest entry is “unfinished”, however green the curve.',
        ),
        table(
          'What paper proves — and never can',
          ['Can prove', 'Cannot prove'],
          [
            ['Frozen rules executed without mid-stress edits', 'Identical behaviour when losses are rent money'],
            ['Simulated fills/delays/slippage still resemble the backtest', 'Real fills at real size: queues, impact, broker rules'],
            ['Signal timing vs current prices; stale-data handling', 'Future regimes resemble the paper window'],
            ['Journal, heat and limit mechanics work operationally', 'Tax, margin, contract-note charges, live order behaviour'],
            ['Expectancy sign over an honest untouched sample', 'That any edge persists beyond this sample'],
          ],
        ),
        example(
          'When paper disagrees',
          'Backtest: +0.20R/trade over 20 trades, assumed-clean fills.',
          'Paper (protocol followed): −0.05R/trade over 30 trades, with slippage and next-bar fills.',
          'First suspects: fill timing a bar late, signals arriving after moves, hand-skipped gap trades.',
          'Divergence is a finding. Mechanics first, obedience second, sample third.',
        ),
        p(
          'That ordering matters. Thirty paper trades at sd≈1R carry SE≈0.18R, so −0.05R may still belong to a mildly positive rule — or a dead one; the pre-set sample, reached, settles it, not mood at trade twelve. On this terminal, /paper holds several books and leaderboards under different mechanics (fresh daily agent funds, short backtest windows, league caps). Read each as its own run, not a verdict on “the strategies”: a green cell this week is not promotion, a red one is not abandonment — both grade before the sample speaks.',
        ),
        watchOut(
          'Paper profit is permission to keep studying',
          'A good paper month proves simulated-fill survival and obedience, for that sample. It does not prove readiness for leveraged size, real margin, or money whose loss changes your month. Promotion is the next chapter’s checklist-gated decision, at a broker — this terminal places no live orders.',
        ),
        keyIdea('Freeze, journal, run untouched to a pre-set sample. Paper grades mechanics and obedience — never your nerve with cash.'),
        tryIt(
          'Write sample goal and no-edit clause atop your journal, then locate in /paper exactly where this run’s trades will be recorded.',
        ),
        note(
          'Empty, loading or tradeless paper books mean no evidence yet — not break-even, not failure. Log feed-quiet days honestly and let the count accumulate from the next genuine signal.',
        ),
      ],
      takeaways: [
        'Pre-register version, sample (trades + time), real risk sheet and no-edit clause before trade one.',
        'Paper proves execution, simulated-fill realism, timing and obedience over the stated sample.',
        'It cannot prove real-money behaviour, real fills/tax/margin, or future regimes.',
        'Divergence order: mechanics, obedience, sample size. Empty paper books are “unknown”, not verdicts.',
      ],
      terms: [
        { term: 'Paper protocol', definition: 'Pre-registered paper-test terms: frozen version, sample goal, sizing rules, no-edit clause, judging point.' },
        { term: 'Pre-registration', definition: 'Writing test rules, sample and failure condition before running, so grading standards cannot move.' },
        { term: 'Fill realism', definition: 'How closely simulated fills match tradable timing, delay, spread, slippage and size effects.' },
        { term: 'Divergence', definition: 'Gap between backtest and paper expectancy, investigated via mechanics, obedience, sample.' },
      ],
      practice: [
        'Write your protocol (version, sample goal, no-edit clause, judging condition) before the next /paper trade.',
        'Log the next five genuine signals as taken or skipped-by-named-clause. Count the skips.',
        'Classify one /paper book by mechanics — window, resets, caps — and write what it can and cannot prove.',
      ],
      quiz: [
        {
          prompt:
            'Protocol: 25 trades or 8 weeks, whichever later. Week 4: 25 trades done, curve lovely. Protocol-consistent move:',
          choices: [
            'Promote to real size — count met',
            'Keep running untouched to week 8; time exposes more weathers',
            'Edit rules now to protect the curve',
            'Stop logging skips',
          ],
          answer: 1,
          why: 'Both conditions bind. Early stopping on a flattering print grades the test with the answer sheet open.',
        },
        {
          prompt:
            'Backtest +0.20R/trade becomes paper −0.05R/trade on a fuller sample. Investigate first:',
          choices: [
            'A new indicator parameter',
            'Declaring paper unlucky; double size',
            'Deleting the paper run',
            'Fill mechanics and obedience — timing, delays, gap-skips, logged edits',
          ],
          answer: 3,
          why: 'Mechanics explain most divergence, obedience next, sample third. Parameter surgery first misdiagnoses measurement as strategy.',
        },
        {
          prompt:
            'Several feed-quiet days leave the paper book tradeless. Honest conclusion:',
          choices: [
            'No paper evidence accumulated; log quiet days and continue the protocol',
            'The strategy is break-even and safe',
            'The strategy has failed',
            'Costs may be assumed zero',
          ],
          answer: 0,
          why: 'Empty is unknown. Silence is recorded as silence, not converted into a verdict in either direction.',
        },
      ],
    },
    {
      slug: 'go-live-guardrails',
      title: 'Go-live guardrails: kill switch before size',
      strap: 'Deployment is a checklist and a stop button, not a mood. This terminal stays paper; any real account inherits these fences first.',
      minutes: 10,
      outcomes: [
        'List guardrails: frozen version, measured costs, pilot size, loss stops, rehearsed kill switch.',
        'Describe the incident playbook: halt, inspect, decide by rule, restart only as new version.',
        'Name this terminal’s paper-only boundary and the separate broker decision.',
      ],
      blocks: [
        p(
          'Everything before this chapter was rehearsal. Deployment — if ever, at a real broker, with money you can lose — is an operations problem whose first item is the ability to stop. A system you cannot halt is not deployed; it is loose. This chapter is deliberately the dullest in the module, because dull is what stands between a bad week and a catastrophe.',
        ),
        table(
          'Guardrail, trigger, action (example numbers — set yours in advance)',
          ['Guardrail', 'Trigger', 'Action, decided now'],
          [
            ['Kill switch (manual)', 'Wrong instrument/size, repeated firing, absurd/stale prices', 'Halt new orders; cancel working ones; flatten/hold per incident rule; log cause'],
            ['Max daily loss', '₹1,500 on ₹1,00,000 (1.5%)', 'No new trades today; review tomorrow, not tonight'],
            ['Max weekly loss', '₹3,000 (3%)', 'Paper-only until weekly review; paused, not “one careful trade”'],
            ['Heat ceiling', '3% planned, stressed 2R fills', 'No additions; overlapping groups cut first'],
            ['Pilot sizing', 'Smallest formula size, pre-set sample', 'Rises only at scheduled reviews, never intraweek'],
            ['Cost verification', 'Contract-note toll ≠ tested assumption', 'Pause; recompute expectancy with measured toll'],
          ],
        ),
        p(
          'Rehearse the kill switch in cold blood at the actual broker surface you would use. Where are cancels? How are positions flattened there? Do working stops persist if the connection drops? How long to a human at support, and what identification at midnight? Administrative — until the morning a rule fires wrong-symbol at four times size. Pre-written answers make that a procedure; improvisation makes it a story told for years.',
        ),
        example(
          'A guardrail counting on schedule',
          'Account ₹1,00,000, per-trade risk ₹500, daily limit ₹1,500 = exactly three planned losses.',
          'Losses at 10:05, 11:40, 13:15 — each logged with toll in the journal line.',
          'At 13:15 the limit fires: no new entries. The afternoon’s “perfect setup” is logged skipped-by-limit.',
          'The limit predicted nothing. It counted, in advance, and closed the shop.',
        ),
        checklist(
          'Deployment checklist — dated and initialled before any first real order',
          'Rulebook frozen/versioned; failure condition and pilot sample written.',
          'Risk sheet signed: per-trade, daily, weekly, heat limits in rupees, with actions.',
          'Costs measured from broker’s current schedule/notes; expectancy recomputed.',
          'Kill switch rehearsed: cancel, flatten, persistence on disconnect.',
          'Broker rules read today: segments, margins, square-offs, order types for your account.',
          'Tax bucket understood, records planned, professional consulted if more than trivial.',
          'Pilot size/sample set; review date on the sheet; journal ready.',
        ),
        steps(
          'Incident playbook, written before deployment',
          'Stop new orders by the rehearsed path; note time and observed defect.',
          'Inspect open positions, working orders, actual fills against the frozen rulebook.',
          'Decide by the written incident rule — flatten, hold to scheduled exits, escalate.',
          'Log prices shown, feed/connection state, every action timestamped.',
          'Restart only when cause is named, fix sits in a new dated version, and the missed guardrail is strengthened.',
        ),
        p(
          'Two boundaries in plainer language. First, this terminal is paper-only: simulated orders, published/simulated data, no live routing, no held funds, no emergency flattening of a real position. Deployment happens elsewhere under a broker’s full contract and risks. Second, a passed checklist promises no profit and advises no deployment; it evidences cheap thinking done while cheap. Concluding that paper is where your trading belongs, permanently, is a successful outcome of this module — not failed nerve.',
        ),
        watchOut(
          'Never debug live with live money mid-session',
          'Repeated wrong firing means the correct trade is no trade: halt, log, fix in a new version, retest on paper. Editing parameters between open orders converts an engineering incident into a gambling session, tuition charged in the only currency that matters.',
        ),
        keyIdea('Permission is a dated checklist, measured toll, rehearsed kill switch and limits that fire on schedule. Missing any: stay on paper.'),
        tryIt(
          'Write the five incident lines in your journal now, simulated. Then test one against reality: could you actually cancel orders on your future broker surface today?',
        ),
        note(
          'Broker interfaces, margins, square-offs and schedules change and differ by account — verify with current broker documentation. Where this terminal shows no data or read-only defaults, deployment questions stay unanswered and the checklist incomplete.',
        ),
      ],
      takeaways: [
        'Deployment = dated checklist: frozen version, measured costs, pilot sample, rehearsed kill switch, loss limits.',
        'Kill switch first: halt, inspect, decide by written rule, log, restart only as a new tested version.',
        'Daily/weekly limits end trading on schedule; size rises only at reviews after pilot samples.',
        'This terminal is paper-only. Real deployment is a separate broker decision — staying on paper can be the right verdict.',
      ],
      terms: [
        { term: 'Kill switch', definition: 'Rehearsed immediate halt of new orders, plus incident-rule handling of working orders/positions.' },
        { term: 'Pilot deployment', definition: 'Smallest-size, pre-set-sample first real run of a frozen rule, judged untouched before any increase.' },
        { term: 'Max daily/weekly loss', definition: 'Precommitted rupee limits whose breach ends new trading and triggers review, not negotiation.' },
        { term: 'Incident playbook', definition: 'Written abnormal-behaviour steps: stop, inspect, decide by rule, log, restart as new version only.' },
      ],
      practice: [
        'Complete the deployment checklist hypothetically, marking unanswerable lines “unknown — verify with broker”. That marks your true distance.',
        'Write the five-line incident playbook; rehearse mentally where cancels/flattening live in /paper’s interface today.',
        'Seal pilot terms in the journal: smallest size, sample goal, review date — untouched until paper protocol completes.',
      ],
      quiz: [
        {
          prompt:
            'Mid-session the system repeatedly fires wrong-instrument, oversized. First playbook move:',
          choices: [
            'Tune parameters between orders and continue',
            'Halt via rehearsed kill switch; inspect positions/fills; decide by written incident rule',
            'Double the next order to average the error away',
            'Wait for the daily limit to solve it',
          ],
          answer: 1,
          why: 'Stop first, inspect second, act by rule third. Live debugging with open positions turns an incident into a gambling session.',
        },
        {
          prompt:
            'Risk ₹500/trade, daily limit ₹1,500, ₹1,00,000 account. Three planned losses today should trigger:',
          choices: [
            'A fourth trade at double size',
            'Tonight’s limit raise to ₹2,000',
            'No new trades today; log the skipped setup; judge at review',
            'Cancelling tomorrow’s review',
          ],
          answer: 2,
          why: '3 × ₹500 = ₹1,500. The guardrail counted losses in advance and closes on schedule; amendments live at reviews.',
        },
        {
          prompt:
            'Accurate deployment statement after a strong paper month:',
          choices: [
            'Full-size deployment is now obligatory',
            'The terminal will route the first live order automatically',
            'Checklists are optional once expectancy is positive',
            'At most, consider a smallest-size pilot after the full checklist — and this terminal remains paper-only throughout',
          ],
          answer: 3,
          why: 'Paper grades simulated mechanics and obedience. Deployment is a separate checklist-gated broker decision; staying on paper is legitimate.',
        },
      ],
    },
  ],
};
