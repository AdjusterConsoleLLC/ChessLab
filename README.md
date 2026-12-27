# ChessLab

[Download for Windows x64](https://github.com/AdjusterConsoleLLC/ChessLab/releases/latest/download/ChessLab-Setup.exe)

Play bots and friends, analyze games with Stockfish, and practice with generated puzzles. Optional local models provide coaching, speech and voice control.

Look for the dark installer icon with the download arrow. The installed app uses the green knight icon. Run the ChessLab Intelligent Setup executable from the latest release on Windows x64. This unsigned build may trigger a publisher warning. Use its default installation folder and ChessLab Release shortcut. No separate server startup is necessary.

## Getting started

Choose a local name on first launch. Leave the Chess.com field empty for a blank library or enter a public username to sync. Each Windows user has a separate release directory at %APPDATA%\ChessLab Release. Profiles share one SQLite file and are for convenience, not access control. Close the app before copying library.sqlite for a manual backup. A version change creates a backup automatically. Uninstall preserves data. No migration of the personal installation happens automatically.

Stockfish runs locally. The setup assistant suggests a Qwen3 tier based on memory and CPU threads. Choose one or use an existing Ollama installation. Open Components for download progress, retries, Piper speech or Whisper microphone support. Keep ChessLab open until installation finishes. Downloads require internet and are checked against the included SHA-256 catalog. Choose your preferred installed model in Settings. Larger models need more disk space and can be slow on CPUs. Automatic updates are on by default starting with version 1.1.1. Automatic downloads check at startup and every six hours and install on exit. Check now also downloads an available update.

## Endless training

Under Training → Plan choose an exercise and click Generate. Adaptive mix uses reviewed mistakes, estimated rating and the available coach to select a topic. Without a language model, a local rule selects a topic. Positions come from randomized opening continuations or newly composed endings. Stockfish ranks legal moves at depth 10. Calculation asks you to find two moves around a simulated reply. Mate in one accepts any immediate mate. Other drills follow the selected engine line, so another playable move may be rejected. Explain solution shows the engine line and requests optional model commentary, which can make mistakes. Use Next position as often as you like or Practice against bot to choose a side. Recent positions are excluded during the session. No lifetime uniqueness guarantee.

## Friends

Open Friends and choose Continue with Google to sign in through your default browser, or use your email and password. Return to ChessLab after Google sign-in. Claim a unique public username once. Names are lowercase, 3–24 characters and start with a letter. Use Search with an exact username, then Send request. Requests wait for the recipient to accept or decline. Sign out before sharing a computer. Your login session is encrypted with Windows user credentials. People with access to the same Windows session can switch local profiles.

Firebase stores account information, usernames, friendships, requests and temporary connection status. Move history, reviews and training stay local unless you enable Cloud sync. See the account ratings section for PvP result data. Both players must run this release or newer and be online for challenges. Choose color and clock in Play → Friend, then choose Challenge. PeerJS uses public signaling and WebRTC. Direct connections may reveal network addresses to other players and some networks block them. Abrupt disconnects can take up to two minutes to appear offline. The free project has usage quotas.

### Playing together

During a friend match, type in Game chat and press Enter or Send. Start voice invites the other player to join. Each player chooses whether to allow microphone access. Use Mute to stop transmitting or Leave voice to end the conversation. ChessLab keeps text in memory and clears it when you leave the session. Audio uses a direct WebRTC call. Both players should update before using these features.

After a completed game, both players enter shared review with text and voice still available. White starts in control. The controller can navigate moves, play variations, and draw arrows and squares. Use Request control or Pass control to switch. Engine settings, notes and board orientation stay personal. Leave review disconnects chat and lets you analyze independently. Choose Rematch from the review screen while both players are still connected. Acceptance starts a fresh game with reversed colors and the original time control. Leaving the review ends the rematch opportunity.

## Shared coach

Both players can type questions or enable Hands-free to ask by voice in a shared review. Each question uses the position where it was asked. The asking player’s Stockfish and optional local model generate one reply for both players. Use Replay or mute audio independently. The controller can illustrate the line on both boards. Coach conversations are shared with the opponent and discarded when the review ends.

## Release updates

On 1.1.0, open Updates, enter `AdjusterConsoleLLC/ChessLab`, enable automatic downloads and select Save. Close the app once the update is ready. Users of 1.0.0 need to run the latest installer once. Later releases use this repository automatically unless you disable downloads.

### Publishing

Increment the version, run npm run dist and then node tools/sign.cjs on the publisher computer. Keep the private signing key outside the project and back it up securely. After pushing the release commit, run `node tools/release.cjs --publish` from the repository with GitHub CLI authenticated. This uploads the signed metadata, the versioned installer and the identical ChessLab-Setup.exe needed for the permanent download link. Include any extra release asset paths after --publish. For manual publishing, run `node tools/release.cjs` and upload all three files before marking the release as latest. A signed feed authenticates updates. It does not provide Windows Authenticode signing.

## Building

Use Node 24 and npm ci followed by npm run dist on Windows x64. The release source includes built web assets. Run Firebase emulators for auth and firestore using project demo-chesslab and firebase.json, then run node tests/smoke.mjs. Regenerate public/social.js with npm run social after editing tools/social.js. The --chesslab-test switch uses disposable directories in the Windows temporary folder. The optional PACKAGED=1 test launches the built executable and TEST_MODEL=1 also downloads the light model.


## Credits

ChessLab source is provided under GPLv3 or later. See LICENSE and licenses. Dependencies retain their own licenses.

- Stockfish.js 19.0.2 Lite single-threaded WASM by the Stockfish contributors and Nathan Rugg, GPLv3, https://github.com/nmrugg/stockfish.js/tree/v19.0.2
- Chessground 10.5.0 from Lichess, GPLv3 or later, https://github.com/lichess-org/chessground
- Chess rules from chess.js, https://github.com/jhlywa/chess.js
- Opening TSV files from https://github.com/lichess-org/chess-openings (CC0)
- Merida set from https://github.com/lichess-org/lila/tree/master/public/piece/merida and Cburnett pieces by Colin M.L. Burnett through Chessground. See https://github.com/lichess-org/lila/blob/master/COPYING.md for art attribution.
- Daily puzzle from Lichess. Game archives from the Chess.com published data API.
- PeerJS, idb-keyval and Lucide icons. See local license notices.



## Multiplayer and training in 1.2

Open Friends and select Public matchmaking to opt in using the Play clock. Choose a rating range and join. Up to 60 recently active cards are checked for matching time and mutual range. Challenges require consent. Peer connections may expose network addresses. Cards show the username, clock, rating, range, connection identifier and timestamp to signed-in users. Leaving requests deletion. Abrupt exits may leave stale records in Firebase.

Communication settings affect match chat and calls. Voice requires joining. Shared coach audio has its own mute button. Use Player options to disconnect chat, block someone or submit a category report with both usernames and timestamp. Reports are private to the project administrators. No automatic sanctions. Engine agreement and move timing are descriptive signals only.

## Account ratings and global standings in 1.3

Open Friends → Leaderboard or select a time pool in Statistics. Sign in on any device to see account ratings. Signed-in players can see usernames, ratings and game counts. Each of Bullet, Blitz, Rapid, Classical, Daily and Unlimited starts at 1200 with K=32. The leaderboard includes players after one confirmed game and loads 50 per page in descending rating order. Firestore breaks ties by document name in descending order.

Both players need 1.3 or newer. Both clients automatically submit the player names, time pool, result and ply count under a session digest. Pending results retry on sign-in or reconnect. Matched results of at least two plies update both standings atomically. Firestore rules verify the rating change and disallow replay. The receipts are private to the participants and project administrators. This checks agreement, not whether two users colluded. Earlier local estimates cannot set global standings. Bot games, imports and practice remain separate.

## Live game recovery in 1.4

When both players have 1.4 or newer and keep the app open, a dropped connection pauses the clocks and starts a 25-second reconnect window. Silent connections are checked every three seconds. Clocks pause after eight seconds of silence and a new connection is attempted after eighteen seconds. ChessLab checks the original peer, session, colors and move history. One legal move in transit can be recovered. Conflicting histories never replace saved moves.

Chat and unsent drafts survive a successful automatic reconnection. Voice shuts off and requires both players to join again. Select Save and disconnect to stop retrying. After a restart or timeout use Rejoin with an online friend or through the same public pool. Manual rejoining requires matching histories and both players' consent.

Use Save drills on a shared answer or Save drills from here during review. Training → Plan stores up to 100 practice positions locally, rotates missed drills and tracks daily completions. Short endgames may yield fewer than five positions.

## Fair play and guided practice in 1.5

Open Fair play in a completed ChessLab PvP review. Stockfish checks the opponent’s moves at depth 13, skipping forced moves and known opening lines. Automatic scans start for games with at least 24 plies while the review is open. Run shorter or historical games manually. Use Auto scan to change the local preference. The current scan stops if you leave the game. Open the move time chart or filter the list, then select a move to inspect the position before it. Shared reviewers need board control to navigate.

The indicators are local descriptive filters. First-choice agreement requires at least 90% over 20 eligible moves. A second signal highlights matching every top choice across at least eight positions with a gap of 100 centipawns or more. A third highlights 85% of at least 15 observed move times within half a second of a median of at least two seconds. Timing statistics ignore very fast moves, daily games, recorded interruptions and excluded positions. Network delay, simple tactics and limited depth can all affect comparisons. These thresholds are uncalibrated and cannot determine whether someone cheated. No scan sends reports, changes ratings or penalizes players. Player options still offers manual reporting.

Training → Plan offers daily goals of 3, 5 or 10 drills. Guided practice uses reviewed mistakes that are due, prioritizes recent recurring weaknesses, then generates new engine exercises. Returning to an unfinished drill restarts that position and preserves hint usage. Weekly progress compares completed drills and unassisted solves across two seven-day windows using local training history. Hint, solution and retry usage counts as assistance for new drills.

## Optional cloud library and opening practice in 1.6

Open Friends → Cloud sync while signed in and choose Enable cloud sync on each device. The Library cloud button also opens this panel. Each local profile links to one Firebase account. Use a separate local profile for a different account. Existing local records merge into that account. Pause sync to stop future transfers. Pausing or signing out leaves downloaded data on the computer and retains cloud copies.

The private library includes completed games, imports, saved studies, favorites, saved game notes, saved board drawings by ply, review results, opening bookmarks, per-side practice schedules, training goals, a guided exercise, retry schedules, recent drill history and saved drills. Use Save markings in the review notes section. Save again with the drawings cleared to remove a saved marking. Live games, connection identifiers, chat, fair-play scans, device preferences and authentication secrets are excluded. Firebase rules restrict client access to the account UID. The library is not end-to-end encrypted. As with any Firebase data, project administrators have access.

Local changes merge when online. Game fields and individual bookmarks have independent revisions. For conflicting changes to the same field the newest device timestamp wins. Keep device clocks accurate. Note history retains up to 12 saved versions. The sync panel reports oversized records above 810,000 bytes per game or for combined training data. These remain local. Stay connected for the initial transfer. Large histories can reach Firebase free-tier quotas. SQLite remains the local store. Keep independent backups.

In Training → Openings choose White or Black and Practice to play one side, with automatic replies. Bookmark lines to use Review due. Hints and mistakes schedule a retry in ten minutes. Unassisted solves extend the interval from one day up to 30 days, separately for each side. Learn remains available for playing both colors.

## My coach and the review queue in 1.7

Open My coach to compare four weeks, twelve weeks, twelve months or your full history. Separate ChessLab PvP, bot and imported games with the Games filter. Results include completed games with a known player side. Draws score half a point. Accuracy and errors per 100 moves count the player's reviewed moves after any starting line. An error means losing at least five points on the engine's 0–100 evaluation scale. Only patterns in at least two distinct games appear as recurring weaknesses. Categories describe engine alternatives or game phases and are coaching heuristics. Inspect the actual moves and retry examples directly.

Weekly reports are calculated on demand from available history, starting Monday in local time. The current week is compared to the same portion of last week. Use the arrows for completed weeks. Training totals include all activities from the retained history of up to 365 drill completions. Open the previous week's report from Play when a reminder appears. Save report exports a text file. AI commentary and Analyze my trends use your configured local model on request. They receive aggregate statistics and coaching themes. Generated text may contain errors. The metrics and Stockfish examples work independently of a language model.

Review next or Queue all adds unreviewed games in the current dashboard selection. Auto review is off by default and adds newly finished games and incoming imports with an identified player. The local queue works one game at a time on non-playing screens and pauses during play, training and analysis. Interrupted games restart their review from the beginning. Completed results are saved using the existing library and optional cloud sync. The queue and generated commentary are local to this installation.

Time management compares errors on moves under two seconds with longer decisions in reviewed timed games where move timings were recorded. Times are approximate. Book, forced and daily moves are excluded. The comparison mixes time controls and does not establish why mistakes happened. Opening practice recommends families with scores of at most 50% in two or more games on the same side.

Training → Openings now has 10,943 offline lines. Search by name, ECO or moves, page through matches and filter by source. The 3,865 named lines use the Lichess CC0 dataset. Another 3,323 move orders reach the same position with the same turn, castling and en passant rights. The 3,755 additional practice branches extend named openings with three to five moves from Stockfish 19 Lite at depth 9. These are illustrative training continuations. They do not give extra book credit in review. Run node tests/openings.mjs to replay and check the catalog.

## Verified coaching and recovery in 1.8

In Analysis use Show me to see up to three arrows in sequence (green, red, blue). Why not my move? compares the last move with Stockfish's preferred line from the same starting position. What happens if? lets you try any legal move. The comparison uses depth 10. During shared review either participant can compare locally and the controller can demonstrate on the board.

ChessLab replays engine variations against the supplied FEN. In position coaching, the local model chooses a teaching focus from a fixed set. ChessLab builds the explanation from legal moves and position facts. If the selection is unsupported or the model is offline, use the engine explanation. Stockfish at limited depth can miss tactics. The aggregate weekly and trend reports still use free-form local AI commentary.

Under Library → Backup or restore → Recovery points, preview a copy and open it as a new profile to check it before replacing anything. Replacing creates a safety copy, pauses cloud sync and disables automatic review. If you re-enable sync, cloud changes can merge back. Recovery points retain the latest 20 per local profile, including manual copies, changes at daily checks, before the first launch of an upgrade, before archive imports, restores and incoming bulk sync batches (10+ pending records). Identical automatic copies are skipped. Copies contain local game and training data, not the sign-in vault. They are in recovery.sqlite alongside the library. Keep independent backups for disk loss. The portable JSON export is for games, notes and favorites only. Cloud sync → Sync details identifies pending and oversized records, plus games with multiple note versions. Use the notes history in review to recover a version.

My coach → Background CPU sets a target busy fraction for a single background Stockfish worker. Eco targets 25%, Balanced 60%, Fast 100%. Auto chooses a target by available logical CPUs and memory. This controls pauses between searches, not system-wide CPU usage. Identical positions reuse up to 1,024 in-memory results at depth 10. The remaining time is estimated from elapsed review work. Failed games have an individual retry button. A game or training session takes priority when the current position search returns.

## Release checks

Build and sign the Windows package, then run node tools/release.cjs to prepare the alias. Set CHESSLAB_PREVIOUS to the prior version, CHESSLAB_7Z to the 7za executable and COACH_MODEL to 1 for the local model checks. Keep both installer versions in dist. Start the Firebase emulators, then run node tools/check-release.cjs. Tests use Chrome, Electron, isolated profiles and both extracted installer payloads. This exercises old-profile migration without installing over a real profile. A successful run records the exact installer hash under build. The publish command requires that hash. Use node tests/benchmark.mjs for a separate comparison of 100 eight-ply lines with and without the position cache.

## Personalized training in 1.9

Under Training → Weekly academy choose a 10, 20 or 30 minute plan. The rolling week schedules a new theme after a day with completed academy exercises. Missed themes carry forward. Due mistakes and saved lines come first. A starter plan opens with mate in one. Each timed block advances between exercises. Pause keeps the remaining time on this computer. Resume starts a new exercise in the current block. Optional local AI can select exercise types during adaptive practice.

My coach → Tactical diagnosis looks for patterns in the engine's suggested continuation. It can classify older reviews on demand. The tests include hand-labeled examples for forks, pins, skewers, deflections and exposed kings. The tags are heuristic, not a measure of tactical understanding. Ambiguous cases go to general calculation. Generated single-answer exercises require separation from the next candidate at the engine's search depth. Mate drills accept any immediate mate. When retrying a personal mistake, ChessLab can check another move against a fresh depth-10 search with a 20-centipawn tolerance.

Training → Repertoire tree uses the board position, turn, castling and en passant rights. Its 23,460 positions include named lines, alternate move orders and Stockfish practice branches. Only your bookmarks and custom repertoire count as saved choices. The branch totals count the first visit per completed game over the first 40 plies from the standard start, from your perspective. The review departure indicator checks your moves at positions where a reply is saved. Train White or Train Black follows the selected branch collection with randomized replies for up to 24 plies. Use PGN for annotated standard-start openings with comments and variations, up to 350,000 characters per import and 180 plies per line. Use Event headers to separate multiple games. Export includes original imported PGN and bookmarked main lines. Custom PGN is included in recovery points and optional cloud training sync, subject to the existing library size limit.

My coach → Training impact compares equal time windows of up to 28 days on each side of an academy session start. Until one exists it uses the earliest retained drill. Game filters separate time controls and known bots from other opponents. Imports without bot metadata count as human. Drills count separately across all sources. New positions are tracked from 1.9 using the retained 365 completions, excluding personal retries, review cards and repertoire practice. The comparisons show associations only.

Training → Endgame school offers randomized White and Black exercises and an exam across seven topics. The bundled first-move results for 68 distinct positions were checked with the Lichess tablebase service (https://tablebase.lichess.ovh, https://github.com/lichess-org/lila-tablebase). Specific objectives such as finding a key square or mating in one narrow the accepted moves. Play it out uses a bot. Analysis offers a separate optional lookup for positions with at most seven pieces, subject to coverage. Only confirmed requests send a FEN to the service. Without a verified response the analysis is labeled engine only.

After changing the opening data, run node tools/opening-index.mjs to regenerate public/positions.json. Run node tests/academy.mjs and node tests/academy-ui.mjs for the academy fixtures and desktop integration. Release checks now include these tests and the coaching fallback test.

## Competitive multiplayer in 2.0

Both players should sign in and open Friends → Arena. Choose a username challenge or the rated queue. The server validates moves, clocks, results and six rating pools. Disconnecting does not stop the clock. Reopen Arena to reconnect. The service seeds standings from the prior account ratings once. Statistics preserves earlier records. New direct games in 2.0 are casual. Older clients must upgrade to join Arena.

Arena relays games, shared review, text and optional voice over TLS. The service can see traffic. Choose relay-only before connecting to avoid direct peer connections. Reconnecting requires fresh voice consent. Private clubs support up to 16 members. Organizers can run unrated round robins and Swiss events, handle disputed results and manage withdrawals.

Use Cases to report a recent game. Evidence includes server moves and timing, excluding voice and chat. Cases expire 30 days after the last case action. Only the designated reviewer can adjudicate, excluding games they played. No restriction is automatic. A reviewer can clear a case or restrict rated play for one or seven days. The affected player can appeal once, or the reporter can appeal a clearance.

### Operating Arena

Set the REVIEWER_UID Worker secret to the verified account ID of the Firebase project owner with a registered ChessLab profile. Recheck it on ownership changes. Never put the ID in client configuration. Deploy with npx wrangler@4 deploy --config tools/arena/wrangler.jsonc and set the WebSocket URL in public/arena-config.json. For desktop integration tests start the demo-chesslab Auth and Firestore emulators and run the following on loopback only. Never set these test variables in production.

    npx.cmd -y wrangler@4 dev --local --config tools/arena/wrangler.jsonc --port 18787 --var TEST_LOCAL:true --var FIRESTORE_HOST:http://127.0.0.1:18080 --persist-to build/arena-local

The small pilot assumes no incremental spend within existing [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) and Firebase quotas. Continuous two-way 16 kHz PCM with base64 uses roughly 308 MB per hour before overhead. Shared chat traffic warnings start at 80% of 500 MB or 300,000 deliveries per UTC day. The relay stops forwarding chat at either threshold. Counters are checkpointed periodically. These limits cannot guarantee a billing ceiling or service availability. Monitor provider metrics including database writes before scaling beyond the single Arena object.
