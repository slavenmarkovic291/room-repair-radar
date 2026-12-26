# Roadmap

## Requested Dec 26 — tile navigation
- [x] Always start on a large main tile menu with no module records shown until opened.
- [x] Supply opens its own category tiles, including Purchase requests and Audit log; details have a parent Back link.
- [x] Signed-in desktop and mobile checks passed: main menu, equipment, all seven Supply categories, parent links, browser Back, reload, large touch targets and department portal URLs. Build OK.

## Requested Dec 21 — Recurring and Infor HMS
- [x] Add a direct Recurring main tab with manager-editable tasks, intervals, assignments, due traffic lights, completion history and assignment/due push reminders.
- [x] Put Infor HMS In-House, Arrivals, Departures and Vacant PDF imports directly in Rooms; show occupancy and a vacant-only filter on maintenance room tiles. Native Infor PDF text is parsed directly without AI; unknown layouts retain the existing reader.
- [x] Verify recurring rules and signed-in workflows: 33 tests pass; create/complete/history/delete cleanup, real 31-room departure PDF preview, mobile layout and unauthenticated cron denial verified. Actual phone push delivery still requires publishing and a subscribed assigned employee. Credit cap for this request: 5.

## Requested Nov 23 — branding and equipment views
- [x] Room Repair Radar name and supplied browser / installed-app icons (64, 180, 192 and 512 px).
- [x] Room-grouped equipment, category / floor / room-type / room filters and device-list switch; room-level add preselects the room.
- [x] PDF / Excel downloads contain exactly filtered equipment; 17 tests pass, signed-in combined filters and both downloads verified with a real modem record, mobile has no overflow. Installed-app icon refresh requires publishing and device refresh.

## Requested Nov 19 — exports and room assets
- [x] Selectable management PDF / Excel exports for every module and Supply category, including key history and KPIs (18 report options, paginated reads).
- [x] Room equipment / appliance serial-number register with room assignment, search and automatic editor/time.
- [x] Signed-in create/edit/readback and deletion verified; PDF and Excel downloads checked, 13 Excel formulas recalculated without errors, mobile layout without overflow, five tests pass. Physical iOS share sheet remains device-dependent.

## Requested Nov 7 — offline PWA
- [x] Add generated offline app-shell caching and startup registration, preserve push handlers; six tests pass, preview has no offline registration, generated worker serves visited pages/assets and fallback with server disconnected in an isolated browser test. Private live data and server actions still require a connection.
- [ ] Verify published Hotel Suite offline startup and closed-app push on a phone: requires publication and a real subscribed device; current verification covers the generated worker, not authenticated offline hotel workflows.

## Requested Nov 4 — shift plan view
- [x] Row order by job title (grouped blocks, divider, kept between visits); display only, verified in preview.
- [ ] Employee multi-select plus LN/NAF filters in the shift plan: discussed, not built yet.


## Requested Oct 30 — review plan before implementation
- [x] Implement VAPID push registration, messaging-only worker, recipient-checked event delivery and bell for Messenger, Runner Dispatch and Maintenance; signed-in bell/badge and unauthorized callback denial verified.
- [ ] Verify closed-app push on a real subscribed phone after publishing; no physical device subscription is available for this check.
- [x] Optional hotel-owned SMTP form, departmental recipients/enable/test controls and isolated asynchronous Supply delivery; encryption and failure isolation tests pass.
- [ ] Verify real SMTP delivery and published socket compatibility: requires a configured hotel mail account and a management session (current test account is a department supervisor).
- [x] Department-configured scheduling: per-shift/day coverage, priority across allocation passes, weekend strategies/fixed workers/compensatory days and seasonal starts; 12 rule tests pass and saved plans are untouched.
- [ ] Verify management settings save/readback: current requesting-user test session is a department supervisor, not management.
- [x] Hotel isolation confirmed: each hotel receives its own app and separate data/settings; no shared multi-hotel management.

## Stage 1 (done)
- [x] Positions (LN, RFT, RPT, Flex 0/10/20) with normal + max hours
- [x] Pay rule per person (2-week Thu period or calendar month)
- [x] Holidays per person (LN = German, others = US)
- [x] Unpaid 30 min break for shifts over 6 h
- [x] Weekly availability per person (day + time window)
- [x] Overtime warning + approval, block above max
- [x] Auto-fill: normal hours only, respects availability

## Stage 2 (next)
- Start order per department (lead first, chosen sequence)
- Suitability per person (early / afternoon / night)
- Minimum coverage (Maintenance 1 person always; winter Nov 1–Apr 1 from 06:00; Front desk 1 per shift)

## Stage 3 (done Oct 12)
- [x] Occupancy forecast: import from report, staff per department from occupied rooms / due outs, holiday skeleton crew

## Done (Oct 10)
- [x] Departments tab, duties in shift window, auto-fill hard weekly cap, department filter, supervisors, 2-row tabs

## Open
- [x] Switch Vacant, In-House/Arrivals/Departures and Forecast recognition to Gemini 3.8 Flash; preserve privacy/PDF support and surface safe gateway errors. 29 tests pass; signed-in PDF picker verified; build OK.
- [ ] Verify real Gemini photo/PDF extraction and Forecast readback: blocked by gateway HTTP 402 "Not enough credits"; no further live calls until credits restored.
- [x] Make every tappable control show its department colour: module tabs, sub-tabs, filters, main actions, photo pickers and header portal links use the department's own colour (Housekeeping red, Front Desk teal, Maintenance blue, Supply magenta, house navy for the schedule); checked on a phone-sized screen.
- [x] Repair Maintenance photo controls using directly tapped native file inputs without forced camera capture: both pickers, append/removal, saved private photo readback and mobile dialog verified; three photo tests pass, no runtime errors. Physical phone camera still needs an on-device check; supported photo formats remain JPG/PNG/WebP.

- [x] Housekeeping dispatch: quick templates, location/note, Supervisor default or Supply/Laundry, Open/Done with automatic identities and targeted live browser alerts. 22 tests passed; signed-in worker → Laundry live receipt → completion → reporter readback verified, mobile checked, no runtime errors. Alerts require the app to remain open; background phone push is not included in this stage.
- [x] Add direct camera capture to Maintenance reporting while retaining existing photo selection; signed-in camera picker, photo append/removal and mobile layout verified. Physical phone camera remains device-dependent and needs an on-device check.
- [x] Fix Front Desk staff room status permissions: root and child department staff check-in/out tested; other and inactive employees denied; inspection remains restricted.
- [x] Hotel manager/superuser self-password change: current password verified; new password saved and subsequent sign-in tested with a disposable management account.
- [x] Fix five blocking security findings; anonymous API access denied, superuser reads and login/logout verified (8 passing tests, fresh scan without blockers).
- Test weekend rotation in the app
- [x] Shift catalog per department, min staff, staggered auto-fill, pay-period weeks, month by work days (Oct 11)
- [x] Hotel Suite Supply Requests: supervisors/leads submit; management/supply/finance edit; leads/supervisors/supply/finance read; New → Ordered → Delivered. Photo fields implemented: item, department, quantity, automatic requester/date, buyer, vendor, urgency, private attachments and comments. Eight tests passed; signed-in submission → Ordered → comment → Delivered and readback verified without runtime errors.
- [ ] Select Daniel/Jodi/Curtis in Supply purchasing access: requires confirmed employee logins; Curtis account pending user creation. Management can grant access using the settings icon in Supply.
- [x] Supply email implementation uses editable department recipients and optional hotel-owned SMTP; real delivery verification is tracked under Oct 30 above.
- [x] Build standalone Maintenance Requests dashboard module modeled on the screenshots, without Teams integration: all staff report with photos; Maintenance team updates/completes, leads/management assign; New/In work/Finished.
- [x] Verify maintenance reporting, private photo access, assignment, progress, completion and permission boundaries: 9 tests passed; PIN reporter → management assignment → Maintenance completion saved and read back in the app, with no runtime errors.

## New (Oct 25)
- [x] Landscape (sideways) support: manifest orientation any; dialogs scroll on short screens; module tabs scroll instead of clipping; verified at 900x420 signed-in
- [ ] Finish and verify new service rhythm: LS day 1 after check-in then every 2nd day; MS day 4 (no linen); FS day 7 (with linen)
- [ ] Finish and verify DND: occupied-room button; persistent service deferral; FD call warning at day 7 without automatic entry
- [x] Messenger: own dashboard tab, 1:1 DMs between any signed-in users (Oct 27)
- [ ] Verify supervisors/leads can edit their department employees (shifts, times, availability)
- [ ] Runner dispatch: all users can order items (verify)
- [x] Fix "Allocate scheduled staff" failure (Middle service rejected by database)
- [x] Room checkbox: animal present in room
- [ ] Messenger group chat: one chat board per department for general info

## Hotel Suite — Room status & Housekeeping
- [x] Correct In-House / Arrivals / Departures date recognition to PMS MMDDYYYY: literal OCR dates converted deterministically; invalid dates rejected. 13 tests passed and live guest-free test photo extracted ambiguous dates correctly. User's actual report still needs re-upload verification.
- [x] Vacant-list photo import: guest-free photo read in signed-in preview, single selected room saved/read back; 15 rule tests pass. Absent and occupied rooms preserved; Clean does not bypass inspection.
- [x] Shared module tabs for room status, schedule and housekeeping
- [x] Private room inventory; supervisors and active Front Desk staff change occupancy; housekeeping inspection before clean release
- [x] Arrival-based light service every 2 days, full service every 4 days
- [x] Daily housekeeping allocation using scheduled staff, five carts and cleaning durations
- [x] Verify workflow, permissions and service rules (21 passing tests; real signed-in room 102 check-in, checkout, allocation and inspection tested then restored; tablet checked)
- [ ] Complete room inventory: 122 room/category pairs imported from guest-free photos. Remaining 14 rooms, full pet/ADA classification and HSE01 cleaning duration need verified guest-free data.

## Done (Oct 15)
- [x] Department pages (/frontdesk …), username + PIN login, role-based landing
- [x] Front Desk required posts use max hours (overtime, approval) before leaving gaps
- [x] Pay period / LN month hours badges + acknowledge dialog before export
- [x] Maintenance weekend chain (Slaven, Tim, Gerald, Quincy, Tom, James + Chirles), 2-person weekend lock
- [x] Supervisors/superusers added directly with start password; several per department
- [x] Plan data readable only when signed in
- Fixed hours per weekday per employee (LN 39/38.5 presets) — done

## Requested Nov 2 — Maintenance shift rules
- [x] "Manual only" option for every employee (auto-fill and weekend rotation skip them)
- [x] Leader chooses own shift (Slaven 07:30–16:00)
- [x] Own shift times per employee: alternating week A/B, winter variants, weekend times (Gerald/Tim swap weekly, Tom winter 06:00, Quincy 5 h weekends)
- [ ] User check: run Auto-fill for Maintenance and confirm the result
- [x] Auto-fill "Whole month" option; per-week caps kept (LN Mon–Sun, others Thu–Wed)
- [x] Hours warning checks each Thu–Wed week (W1/W2) inside the pay period for RFT/RPT/Flex

## Requested Nov 16 — maintenance remix
- [x] Tabs reduced to Rooms, Repairs, Supply, Team feed, Staff (logins); username + PIN login kept.
- [x] Room checklist (door frame, silicone, hairdryer, radiator + size, ceiling fan + note, floor, custom defects) with automatic name/time and history; offline ticks queued and synced.
- [x] Team group feed with automatic author/time.
- [x] "Add room" button (admins; ranges like 101-157). Original app room list is not stored in code — user enters numbers.
- [x] Login: existing account granted manager rights (first-admin rule had not run).
- [ ] Signed-in check of ticks, feed and offline sync: remix has no user accounts yet.

## Requested Nov 17 — enterprise features
- [x] Colour-coded buttons by action type (Rooms, Repairs, Supply, new modules; older schedule screens keep their look)
- [x] Key Control sub-tab in Supply (check out / return, holder, audit)
- [x] Utilities meter readings (water, electricity, gas; optional photo)
- [x] Fire & life safety inspections with green/amber/red status
- [x] Management dashboard: material cost per room, top-5 defects, repair time by priority, compliance traffic light
