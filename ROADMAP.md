# ChessLab development roadmap

Priorities established with the 1.7.0 Windows release. Version numbers indicate sequence, not delivery commitments. This file is the planning record. Features stay proposed until scheduled and pass their acceptance checks before being marked shipped.

## Product goal

Help a player find a recurring mistake, understand it, practice it, and see whether it happens less often in real games. Protect the player's library and make competitive results trustworthy as the community grows.

## Ranking

Rank reflects player benefit, risk of harm, frequency of use and prerequisites. Effort is relative. S means a contained change, M involves multiple screens or data flows, and L involves infrastructure, migration or substantial new chess logic. Confirm a budget before enabling paid services.

### 1.8 · Reliable coaching and data recovery

Implemented for 1.8.0. The Windows release checks cover isolated upgrades from 1.7, restore previews, move legality, shared review, rule fixtures and signed update recovery. Tests and reproduction steps are in the README. The position cache reduced searches from 900 to 410 on 100 eight-ply opening samples (12.67 to 9.44 seconds in one local run). Full-game performance depends on position overlap. Recovery restores profile data, not a previous Windows executable.

| Rank | Priority | Initiative | Effort | Acceptance criteria |
|---|---|---|---|---|
| 1 | P0 | Verify coaching against the position | M | Check every suggested move and variation against the exact board. Ground tactical claims in Stockfish lines, show Show me and Why not my move actions, and fall back to engine text when evidence is missing. Test flipped boards, promotions, custom starts and shared review. |
| 2 | P0 | Recoverable libraries and sync conflicts | M | Create versioned local snapshots before upgrades and bulk merges. Preview restores, retain both conflicting notes and show unsynced records. Restore to a clean profile offline and confirm game, annotation, repertoire and training counts plus content. Exclude credentials. |
| 3 | P0 | Rules and release regression tests | M | Gate releases on tests for repetition claims, automatic draws, flag falls with mating exceptions, castling, en passant and underpromotion. Exercise installer upgrade, failed download, previous-version recovery and profile preservation. |
| 4 | P1 | Faster reviews on everyday hardware | M | Add CPU limits, estimated completion time and per-game retry. Benchmark the same 100 games before and after. Verify an interrupted queue resumes without duplicates and live games take priority. |

### 1.9 · Personalized training

Implemented for 1.9.0. The academy adds weekly timed sessions, tactical diagnosis, a position-based opening tree with annotated PGN, training impact comparisons and seven endgame topics. The academy fixtures and packaged desktop tests cover moves, alternative branches, timing, older reviews and first-attempt tracking. See the README for data coverage and limitations.

| Rank | Priority | Initiative | Effort | Acceptance criteria |
|---|---|---|---|---|
| 5 | P1 | Adaptive weekly training plan | M | Offer 10, 20 and 30 minute sessions. Use recurring mistakes, available time and upcoming reviews. Explain each choice, reschedule missed days and show progress on unseen positions. Provide a starter plan for new players. |
| 6 | P1 | Tactical diagnosis and puzzle quality | L | Detect forks, pins, skewers, deflections and exposed kings using position changes and engine replies. Reject ambiguous single-answer exercises or accept equivalent solutions. Validate tags on a manually labeled set and display uncertain cases as general calculation. |
| 7 | P1 | Interactive opening repertoire tree | L | Navigate by position across transpositions. Show personal results and sample size at each branch, highlight the first departure from a saved repertoire, train replies on either side and round-trip annotated PGN. Preserve existing bookmarks. |
| 8 | P1 | Prove improvement in real games | M | Compare errors per 100 reviewed moves and first-attempt solves before and after training. Separate time controls and bot games from human games. Show sample sizes, review coverage and insufficient-data states. Avoid attributing improvement to training alone. |
| 9 | P1 | Practical endgame school | M | Teach opposition, key squares, Lucena and Philidor positions with randomized starts and both colors. Verify supported endings with optional tablebases. Clearly label engine-only evaluations when offline or outside coverage. |

### 2.0 · Competitive multiplayer

Next proposed priorities are authoritative rated play, relay connectivity and fair-play appeals. Complete both before expanding rated competition. Move them ahead of training if public match volume or unresolved disputes increase substantially.

| Rank | Priority | Initiative | Effort | Acceptance criteria |
|---|---|---|---|---|
| 10 | P1 | Authoritative rated games | L | A trusted service validates each move, clock, game ending and rating update. Test conflicting results, disconnects, duplicate submissions and mixed versions. Preserve existing standings and separate unrated play. Estimate recurring cost before rollout. |
| 11 | P1 | Connection reliability and privacy | L | Add relay fallback, a relay-only option and clear connection diagnostics. Test restrictive networks, restart recovery, voice re-consent and clock consistency. Measure relay traffic and set budget alerts. |
| 12 | P1 | Fair-play review and appeals | L | Let players attach a game to a private report, see case status and appeal decisions. Restrict reviewer access and define evidence retention. Require human review for sanctions. Never ban on engine agreement alone. |
| 13 | P2 | Clubs and tournaments | L | Start with private round robins, invitations, pairings, standings and tiebreaks. Test withdrawals, byes and disputed games. Add Swiss events after a pilot. |

### Later opportunities

14. **Accessible play and voice controls** · Test keyboard-only play, screen reader announcements, color-independent feedback and confirmation of ambiguous spoken moves. Accessibility regressions in existing features remain immediate fixes.
15. **Shared study rooms** · Reopen an annotated analysis with a friend, retain variations by author and support read-only spectators with explicit permissions.
16. **Additional platforms** · Measure demand for a browser companion, macOS and Linux. Pilot read-only reports and opening practice before porting engines, microphone features and installers.

## Release and measurement policy

- P0 blocks the proposed next stable milestone. P1 is a major planned improvement. P2 follows its prerequisites. Data loss, broken rules and privacy regressions take precedence regardless of rank.
- Track results locally by default. Use opt-in pilot data for cross-player comparisons. Do not collect raw audio, chat, private game annotations or model prompts for product analytics.
- Establish a 1.7 baseline using fixed test positions, representative libraries and interrupted network sessions. Track illegal suggestions displayed, verified restore success, review throughput, first-attempt solves, recurring errors per 100 moves and rated games ending in unresolved states.
- For each milestone, update the README, run unit and packaged desktop tests, check a clean installation and an upgrade, and verify the signed feed against the published installer. Use an opt-in preview before broad deployment of storage or multiplayer migrations.
- At each release, record shipped versions, test evidence, open defects and the next three priorities. Re-rank after pilot feedback. Do not treat catalog size, model confidence or raw engine agreement as measures of learning.
