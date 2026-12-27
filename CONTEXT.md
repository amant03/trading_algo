# Stock Research

This context defines how TradeAlgo presents company research to a person deciding what to learn next. The product separates a plain-language reading of a stock from the detailed evidence and calculations behind it.

## Language

**Market Insights**:
The market-wide page that highlights what is moving and which names merit a closer look.
_Avoid_: Dashboard, terminal home

**Stock Insights**:
A customer-facing summary for one listed company: what it does, what current checks find encouraging, what deserves attention, recent context, and where to inspect the evidence.
_Avoid_: Buy/sell recommendation, AI verdict

**Overview**:
The company snapshot: price history, company profile and nearby competitors. It is not the page for every detailed ratio or indicator.
_Avoid_: Raw data dump

**Analysis detail**:
The underlying ratios, chart indicators, filings, call notes, headlines and model rules that explain or qualify an insight.
_Avoid_: Engine

**Peer**:
A listed company grouped with another by reported sector or industry data. Similar classification does not prove that the companies compete directly.
_Avoid_: Direct competitor, unless verified

**Supply-chain dependency**:
A counterparty a company is disclosed to depend on for inputs (cost side) or output (revenue side), taken only from what the company or a listed counterparty itself disclosed across quarterly results, annual reports and rating rationales. Repetition across filings and a stated share of purchases/revenue strengthen a dependency; sector similarity alone never creates one.
_Avoid_: Sector peer, guessed vendor/customer relationship

**Strength**:
A favorable observation supported by available company or market data. It is a point to investigate, not proof of future performance.
_Avoid_: Guarantee, buy signal

**Watch-out**:
A risk, missing input, conflicting signal or uncertainty a person should review before relying on an insight.
_Avoid_: Sell signal, unless explicitly describing a model output

**Model check**:
A rule-based screen that organizes ratios or price behavior. Its status is a heuristic, not a probability or investment recommendation.
_Avoid_: AI prediction, conviction probability

**Learn course**:
The ordered set of modules under `/learn` that teaches market concepts in dependency order, from price formation to risk and systems.
_Avoid_: Blog, tips feed

**Learning path**:
A curated sequence of modules for a goal (starting out, investing, trading with a system, derivatives). A path orders modules; it does not lock content.
_Avoid_: Level gate, paywall

**Module**:
An outcome-bounded unit of the course with its prerequisites (empty only for the entry module), a project, and chapters that build one capability.
_Avoid_: Category, tag

**Chapter**:
One lesson with stated outcomes, worked examples, practice tasks, key terms, and checks. Reading a chapter is weaker than answering its checks correctly.
_Avoid_: Article, post

**Check yourself**:
The scenario questions at the end of a chapter. Answering every question correctly completes the chapter; marking read only records that it was skimmed.
_Avoid_: Exam, score, certification

**Glossary term**:
A plain-language definition tied to the chapter that first uses the term.
_Avoid_: Jargon list

**Paper Trades**:
The simulated trading surface under `/paper`. Its default tab is a league of fourteen independent agents, each starting every NSE session with ₹10,000 and capped at a 2% loss per trade. Trades use virtual money and are not sent to an exchange.
_Avoid_: Live trading account, India Paper Lab

**Agent league**:
Fourteen side-by-side paper accounts: eleven strategy agents (MA cross, RSI reversal, MACD, Bollinger, VWAP, Donchian, Stochastic, sector rotation, news fusion, Bot Brain ensemble, Kite CLI terminal checklist) plus three chart-pattern agents fed by the nightly Technical Charts scan. Each agent has its own P&L, trade ledger and lesson so strategies are comparable.
_Avoid_: Portfolio (they are independent accounts)

**Backtesting**:
A five-session re-run of a separate, fixed five-strategy rule book, shown under `/paper` on the Backtesting tab. It is a historical test, not a second account and not live trading; the live scoreboard is Paper Trades.
_Avoid_: Weekly Replay, live session, second book

**Bots tab**:
The fifth `/paper` tab: every agent side by side over the last 7, 15 or all stored sessions, with P&L, trade counts, why idle bots stayed out, major win/loss learnings, and a per-bot modal listing every round trip in the window.
_Avoid_: Bot Brain (that tab is the learning record, not per-bot P&L)
