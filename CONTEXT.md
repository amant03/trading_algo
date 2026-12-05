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

**Strength**:
A favorable observation supported by available company or market data. It is a point to investigate, not proof of future performance.
_Avoid_: Guarantee, buy signal

**Watch-out**:
A risk, missing input, conflicting signal or uncertainty a person should review before relying on an insight.
_Avoid_: Sell signal, unless explicitly describing a model output

**Model check**:
A rule-based screen that organizes ratios or price behavior. Its status is a heuristic, not a probability or investment recommendation.
_Avoid_: AI prediction, conviction probability

**Paper Lab**:
A set of simulated strategy books for learning and review. Trades use virtual money and are not sent to an exchange.
_Avoid_: Live trading account
