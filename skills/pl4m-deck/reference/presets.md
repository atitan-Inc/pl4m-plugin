# Deck presets: three slide sequences

A preset is an **order of layouts** for a common kind of talk, built only
from the layouts in [../SKILL.md](../SKILL.md#layouts). Start from the one
that fits, then cut slides; never pad to fill the list. Every title is
still an assertion. `../templates/example-deck-status.html` is the
status-update preset, built and rendered; `example-deck.html` follows the
pitch arc.

## Pitch (8–10 slides, 10 minutes)

For: asking for money, time, a yes. The ask is on the last slide **and**
said on the second.

| # | layout | carries |
|---|---|---|
| 1 | `title` | what and for whom, in one line |
| 2 | `statement` | the answer and the ask, in one sentence |
| 3 | `big-number` | the size of the problem |
| 4 | `bullets` or `quote` | who has it, in their words |
| 5 | `two-col` | before / after with the answer |
| 6 | `chart` | the evidence it works (`pl4m-chart`) |
| 7 | `bullets` | how: three steps, no more |
| 8 | `big-number` | what it costs, or what it returns |
| 9 | `closing` | the ask, the date, who decides |

## Technical review (8–12 slides, 20 minutes)

For: a design or incident review in front of engineers. Decision first,
then enough design to argue with, then the risks.

| # | layout | carries |
|---|---|---|
| 1 | `title` | system, reviewers, date |
| 2 | `statement` | the decision you want from this room |
| 3 | `bullets` | context: what changed, what's broken |
| 4 | `chart` | the architecture diagram (inline SVG, the `pl4m-diagram` method) |
| 5 | `chart` | the flow that's new (sequence diagram) |
| 6 | `compare` | the chosen option against the runner-up |
| 7 | `chart` | the number that matters: latency, cost, error rate (`pl4m-chart`) |
| 8 | `bullets` | risks, each with its mitigation |
| 9 | `bullets` | rollout: phases and gates |
| 10 | `closing` | the decision again, open questions with owners |

Keep the full spec in a `pl4m-spec` page and link it from the closing
slide; the deck is the 20-minute version.

## Status update (6–8 slides, 5 minutes)

For: a weekly or monthly update to people who don't need the detail. The
verdict on slide 2, numbers on slide 3, asks before the end.

| # | layout | carries |
|---|---|---|
| 1 | `title` | project, period, date |
| 2 | `statement` | the verdict: on track / at risk / off track, and why, in one sentence |
| 3 | `metrics` (new) | 3 numbers, each with its comparison and a sparkline |
| 4 | `chart` | progress against plan (`pl4m-chart` line) |
| 5 | `bullets` | done since last time (≤ 5) |
| 6 | `two-col` | risks / what we need |
| 7 | `closing` | the next milestone and the date of the next update |

### The `metrics` layout

```html
<section class="slide" data-layout="metrics" id="s3" aria-label="Numbers">
  <h3>Three numbers, all up</h3>
  <div class="kpis">
    <div class="stat"><span class="stat-value">1,284</span>
      <span class="stat-label">loans (962 last year)</span><div class="spark" id="k1"></div></div>
    …
  </div>
</section>
```

Then `PL4MChart.render("#k1", "sparkline", { title: "Loans per month", values })`.
A sparkline never stands alone: the number and its comparison are the
content, the line is the shape.
