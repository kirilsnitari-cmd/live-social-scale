# Community Copilot redesign

## Experience
- Replace the current form-heavy sheet with a compact three-state flow: input, analysis, and draft review.
- Use a warm cream sheet, LiveSocial community branding, coral/orange event accents, and a purple-to-coral primary action.
- Keep the sheet within 90% of the screen, lock the page behind it, use one efficient scroll area, and keep actions visible above the iPhone safe area and keyboard.

## Input and analysis
- Add the new title, subtitle, compact schedule input, example, “Create event drafts” action, and an integrated “Scan poster with AI” upload path.
- Show a staged friendly analysis indicator with the three requested messages.
- Reuse the existing protected poster-reading endpoint; poster results become reviewable drafts and are never published automatically.

## Draft review
- Present a result summary and collapsed event cards with date/frequency, time, place, and readiness badges.
- Expand one card at a time for editing; clearly mark missing or uncertain values and keep participant limits empty unless explicitly supplied.
- Keep existing per-event publish, draft, and discard actions so every event requires an owner decision.
- Add a sticky action bar for reviewing all results and saving valid results as drafts.

## Recurring schedules
- Extend the assistant’s proposal format to identify recurring weekdays without creating database records.
- Ask for first date, last date or number of weeks, and times, then generate individual review drafts in the browser.
- Preserve existing permissions, approval rules, event insertion, routing, and publication safety.

## Validation
- Verify input, analysis, collapsed/expanded review, poster upload entry, recurring-series generation, sticky actions, keyboard-safe scrolling, and mobile/desktop sizing.
- Run the project checks and inspect the result in the live mobile preview.
