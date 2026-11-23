<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Employees sign in with username + PIN mapped to a hidden internal email/password (src/lib/staff-login.ts); only the server function creates these logins so supervisors never need admin keys.
- Department portals live at /$dept (slug of the root department name); access is decided client-side by role and enforced by database policies.
- Department-scoped reads use authenticated database helpers tied to the caller, not browser filters; this prevents cross-department API access.
- Sign-out cancels queries and clears the query cache before clearing the session; protected records must not survive logout.
- Hotel Suite modules share SuiteModules navigation in management and department portals, keeping Schedule independent from room operations.
- Room occupancy is protected by database role checks and validation triggers; clean release requires housekeeping management and no guest identity fields exist.
- Self-password changes use the caller's Auth updateUser with current_password, never an admin reset or caller-provided identity, to preserve account ownership and password verification.
- Housekeeping allocation is calculated in an authenticated server function from real scheduled workers; shared pure rules calculate service cadence and cart workloads for testability.
- DND deferral is persisted on the room by a database trigger, resolved against completed tasks by shared service rules, and never permits automatic entry while DND remains active; column-sensitive triggers keep DND-only staff from changing occupancy.
- Vacant photo imports use authenticated preview/save server functions and shared pure import decisions; caller-scoped writes preserve database inspection rules and skip occupied or concurrently changed rooms.
- Report recognition uses request-scoped Gemini Chat Completions with shared server-only model/error configuration; room imports retain the streaming AI SDK and forecast retains raw streaming HTTP to preserve existing workflows.
- Maintenance requests use caller-scoped database writes with validation triggers separating report, work and assignment rights; private photo paths are tied to a request and its reporter so photos never become public.
- Supply purchasing access uses a separate protected permission table, assigned by management to active employee logins; caller-scoped writes and triggers protect request identity, order changes and private attachments.
- Housekeeping dispatch uses caller-scoped writes, recipient-specific RLS, immutable call details and trigger-recorded identities; its shared Suite subscription keeps targeted browser alerts active across module tabs.
- Guest-list (in-house/arrivals/departures) photo imports return only room numbers, codes and dates from a server-only AI helper; shared pure rules in src/lib/inhouse-import.ts decide status changes so database trigger rules (check-in only from clean) stay authoritative.
- Guest-list OCR copies printed dates verbatim into a separate extraction schema; shared deterministic parsing validates and normalizes them before preview/save, preventing AI month/day conversion errors.

- Maintenance photo controls expose a native file input over the design-system control without forced capture or synthetic clicks, keeping selection compatible with mobile browser pickers.
- Controls are coloured by action through semantic tokens (action/success/warning/destructive/neutral Button variants, ACTION tones in src/lib/dept-tone.ts), never hardcoded colour utilities, so meaning stays consistent and readable in light and dark mode.
- Dashboard KPIs, compliance traffic lights and meter spike detection are pure functions in src/lib/kpi.ts so the rules stay testable.
- Each hotel deploys a separate app/backend; notification configuration and subscriptions are per deployment to prevent cross-hotel data mixing.
- Notifications originate from database triggers into an event-deduplicated delivery table and pg_net callbacks; capability authentication and audience rechecks protect delivery, while failures never roll back core records and management retries are bounded.
- Offline app-shell caching uses vite-plugin-pwa generateSW at /sw.js with a single preview-safe registrar; imported /messaging-sw.js preserves push in production and messaging-only previews, while authenticated APIs and private files remain uncached to preserve access boundaries.
- SMTP credentials are server-only AES-GCM ciphertext, and delivery uses Worker TCP sockets rather than a Node SMTP package.
- Scheduling extends existing typed department and employee settings with optional backward-compatible fields; saved schedules are never regenerated on settings edits.

- Personal shift times (A/B weeks, winter, weekend) and manual-only live on the employee row and are resolved by src/lib/shift-times.ts before department shifts, so per-person rules need no code changes.
- Shift plan row order (A–Z or grouped by job title) is a display-only preference in src/lib/plan-order.ts; auto-fill, hour checks and every write must stay independent of it so grouping can never change who is scheduled.
- Room maintenance checks are an append-only log (latest entry per room+item is current); offline ticks queue in localStorage with client ids and sync idempotently, author/time stamped by DB trigger.
- Inventory stock, tool check-out and service changes go through the process_inventory_transaction database function (role checks, no negative stock, audit row in one step); pure badge/order rules live in src/lib/inventory.ts. Inventory alerts use the hotel SMTP account, not a separate email provider.
- Management reports paginate caller-scoped reads and generate PDF/Excel only on demand; prepare files before download to preserve mobile user activation.
- Room assets reference rooms; RLS limits writes to hotel staff and deletion to inventory managers, while a trigger stamps immutable creator and current editor identities.

- Equipment views and exports use the same pure filtered rows; paginate reads so hotel-wide results are complete.
