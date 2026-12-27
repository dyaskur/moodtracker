# 23 Calm & support

An offline `/support` page provides a short breathing guide and a personal safety plan. It is reachable from the calendar and the headers of Report, Journal and Settings. Use two columns on tablets and one on phones.

## Included

- Box breathing (4–4–4–4) and 4–7–8 breathing, four cycles with an explicit stop button. Stop when the page is hidden or left; reduced motion disables the circle's scaling. The guide is optional and tells people to stop if uncomfortable, dizzy or short of breath.
- Five independently saved plan fields: early warning signs, grounding steps, trusted contacts, clinician details and safer surroundings. Each field saves through the existing retry/banner mechanism into Dexie's local `plan` table.
- Indonesia's Healing119.id, US 988 and an international helpline finder, labeled by country rather than inferred from interface language. Calls require phone service; websites and chat require internet. Nothing contacts someone automatically.
- English and Indonesian text. Backup format 4 includes the plan. Merge keeps existing local fields, including intentional blanks; replace replaces the plan, and replacing with an older backup clears it.
- Format-4 files must contain a plan array; only older formats may omit it. Backups read the saved plan from the database and refuse export while this window has unsaved changes.
- A device-only restore generation prevents a failed plan write in another window from undoing a restore. Conflicting text stays available to copy, with editing paused until that window reloads. Old background reads cannot revert newer plan edits.

## Checks

- [x] Breathing transitions at the specified times, ends after four cycles and stops on request.
- [x] A plan written offline survives navigation and reload.
- [x] Backup round-trip preserves the plan; merge and older-backup replacement follow the rules above.
- [x] A failed save in another window cannot undo merge or replace. A committed restore with a failed screen refresh still applies settings and restarts the screen.
- [x] Phone and tablet layouts, dark mode and Indonesian text render without horizontal overflow.
- [ ] Check phone/SMS link handoff and external websites on a real phone without placing test calls to crisis services; they are not offline services.

## Sources checked for the support links and breathing instructions

- [Kementerian Kesehatan: Healing119.id and 119 extension 8](https://kesprimkom.kemkes.go.id/konten/126/151/0/cegah-bunuh-diri-dukung-kesehatan-jiwa-kenali-layanan-healing119-id). Opening hours are not promised in the app.
- [Healing119.id](https://healing119.id/), including its WhatsApp entry point.
- [988 Lifeline](https://988lifeline.org/), for people in the United States.
- [Find A Helpline](https://findahelpline.com/), for country-specific services.
- [American Heart Association: stress management](https://www.heart.org/en/healthy-living/healthy-lifestyle/stress-management), breathing techniques and stopping when dizzy or lightheaded.
