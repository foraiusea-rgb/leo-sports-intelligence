# Football handicap markets

The advanced football score-grid analysis now derives two additional market families from the same normalized Dixon–Coles score matrix:

- **Asian handicap:** home-team lines -1.5, -0.5, +0.5 and +1.5. Each line reports HOME cover, PUSH and AWAY cover. Because these are half-goal lines, PUSH is structurally zero. Quarter-goal lines are deliberately not included because they require split-stake settlement logic.
- **European handicap:** home-team lines -1, 0 and +1. Each line reports HOME, DRAW and AWAY after applying the stated handicap to the home score.

The line is expressed from the home team's perspective: -1 means the home team starts one goal behind; +1 means it starts one goal ahead. Probabilities are summed from the score grid, not independently estimated by AI.

These markets are saved as immutable forecast rows in the existing advanced-analysis run. They remain rejected by default and experimental/uncalibrated. They inherit all underlying score-grid limitations: historical xG/goals inputs, simplified Dixon–Coles adjustment, no lineups/injuries/player props, and no market calibration. A zero-probability push for half-goal Asian lines is retained in the response schema for consistency.

Automated tests check distribution sums and handicap output shape. No real orders or betting functionality are introduced.
