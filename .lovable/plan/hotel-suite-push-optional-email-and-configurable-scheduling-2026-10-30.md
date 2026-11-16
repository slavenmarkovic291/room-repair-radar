# Hotel Suite: Push, optional email and configurable scheduling

## Scope and confirmed decision
Each hotel receives its **own app instance**, with separate data, employees, mail settings and push subscriptions. This is not a shared multi-hotel account system.

Implement in three stages, preserving current design, saved schedules, room workflows and access rules. No PMS extensions, payments, department group chat or temporary-agency staffing in this request.

## Stage 1 — Real phone push
- Replace the bell's permission-only action with permission **and device registration**. Show enabled only after registration succeeds; support disabling that device and retrying failed registration.
- Messenger: notify only the recipient of a new private message.
- Runner Dispatch: notify authorized recipients of the selected target: Laundry, Supply or Housekeeping Supervisor.
- Maintenance: notify the Maintenance team about new tickets; notify newly assigned workers about assignment changes. Do not alert on unrelated edits or notify the event author about their own action.
- Retain the existing orange badges and live updates. Prevent duplicate local/system alerts for the same event.
- Notifications open the correct module after sign-in. Use generic lock-screen text, not private message bodies or guest details.
- Use Android notifications with requested vibration and default system sound. Device settings can silence them; no website can override those settings or Android force-stop restrictions.

**Checks:** signed-in device registration and removal; recipient isolation; new message, targeted call and assignment; expired subscriptions; duplicate events; signed-out access denied. Final closed-app delivery requires the published app and a physical phone. Clearly separate that result from preview tests.

## Stage 2 — Optional hotel-owned email
- Add **Email settings** in management: SMTP host, port, connection security, username, write-only password, sender name and sender address. Only hotel management can manage mail credentials.
- In Departments, add editable comma-separated recipient addresses and an enabled/disabled switch. Validate addresses and offer **Send test email** with a clear success/failure result.
- For a new Supply request, use the **requesting department's** recipients. Include item, department, quantity, urgency, creator and an authenticated app link. No fixed Jodi address; she can be configured as a recipient.
- Save the Supply request independently of delivery. Missing configuration, disabled notifications, SMTP timeout or rejection must never prevent saving or using the app.
- Record a safe delivery outcome for management; retries must not create another Supply request or intentionally send an already-delivered notice again.

**Important compatibility correction:** a host, username and password are not sufficient for every mail provider. Microsoft 365 or Google Workspace may require OAuth, an app password, or administrator authorization. Validate the supported secure SMTP connection in the published environment before claiming delivery works. If a hotel's provider requires an external relay or additional OAuth setup, explain the requirement and obtain approval before adding that service. Do not silently substitute a fixed provider.

**Checks:** settings permissions; valid/invalid recipients; disabled/unconfigured email; successful test send with real hotel-provided credentials; timeout/authentication failure; Supply saved and readable even when delivery fails.

## Stage 3 — Scheduling settings in Departments
Extend existing settings rather than replace the scheduling system:

1. **Coverage:** editable shift times, minimum staff per weekday **and shift**, and must-cover flag. Zero means no requirement for that day. Keep forecast-driven daily demand and holiday staffing.
2. **Assignment priority:** configurable ordered criteria such as leads first, full-time before part-time, then fillers. Availability, hours limits and required coverage stay authoritative; preferences cannot override them.
3. **Weekends:** explicit chain/round-robin, alternating weekends and demand-based strategies; a **Fixed weekend worker** switch; selectable compensatory weekdays per employee, with department defaults.
4. **Seasons:** selectable months and alternative earlier start time. Preserve the current November–March winter behavior as initial configuration.

Backfill the current hotel's rules into settings before switching the engine. Existing generated and manual shifts remain unchanged. New settings affect future generation, not historical plans. Keep employee availability, pay periods, overtime warnings and export acknowledgement.

**Checks:** default settings reproduce current Front Desk, Maintenance and Housekeeping behavior; required-post gaps; per-day/shift minima; priority choices; fixed-weekend workers and rotating workers; compensatory weekdays; seasonal boundaries; availability/hour limits; saved history unchanged.

## Technical implementation
- TanStack server functions for authenticated settings and subscription actions; caller-scoped reads and server-validated management permissions. New schema uses explicit grants and RLS through the migration tool.
- Dedicated `/sw.js` **messaging worker only**: push and notification-click handlers, no offline cache or app-shell replacement. VAPID public key goes to devices; private key stays server-side. Use Worker-compatible Web Push encryption/signing, not Node-only packages.
- Persist device subscriptions with user ownership. Validate push endpoints, guard against internal-network requests, and remove expired endpoints on permanent delivery failures.
- Generate notification events from trusted database changes, resolve recipients server-side, and wake delivery through an authenticated event callback. Use persistent deduplication and bounded retries rather than browser timers or a permanently polling job.
- SMTP credentials remain server-side and encrypted with a separate secret; never return stored passwords, put them in browser storage, or include them in errors. Restrict SMTP destinations/ports and reject unsafe internal hosts.
- Asynchronous delivery must have a supported background execution mechanism. An unawaited promise alone is not reliable in this hosting environment. Verify wake-up and delivery failure behavior before marking the feature complete.
- Main areas: `SuiteModules.tsx`, `device-notify.ts`, existing Messenger/Dispatch/Maintenance alert and write paths, Supply submission, `DepartmentsTab.tsx`, `EmployeeDialog.tsx`, `data.ts`, `hours.ts`, `rotation.ts`, plus focused notification/email modules, tests and additive migrations.
- Record implementation decisions in `AGENTS.md`; update the roadmap after each stage. Inspect changed content routes for app-specific metadata. Publishing requires your explicit request.

## Completion reporting
For each stage, report what works, tests performed and any external blocker. Email delivery cannot be verified until a real hotel mail account is configured. Physical Android closed-app push cannot be verified solely from desktop browser tests.