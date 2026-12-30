# Android and Wear OS notifications

Install the Android phone app and open **Settings → Notifications**. All categories start off.
Choose **Allow notifications** if prompted. Check Android notification settings for blocked categories.
On phones that offer **Alarms & reminders**, allow precise alarms for more predictable delivery.
The app uses inexact alarms when precise access is unavailable. After revoking alarm access, reopen
the app to rebuild its schedule. Battery restrictions, a force stop, Do Not Disturb and phone power
can affect delivery. Use an independent backup for critical reminders.

Android mirrors phone notifications to connected watches. In the watch companion app on the phone,
allow notifications from MoodTracker. The watch does not run an independent alarm. The Wear OS
journal sharing switch is separate from notification mirroring.

## Set a schedule

- **Medication reminders** uses scheduled medications under **Settings → Medications**.
  Enable the category and each medication, then enter one local time per dose, earliest first.
  Incomplete schedules and as-needed medications have no alerts. Recheck times after changing
  the number of daily doses. A day with a different logged dose count keeps its own history.
- **Daily Goals** uses each goal's reminder time on its active dates. The in-app banner is still
  available without Android notifications.
- **Mood check-in** and **Journal reminder** each have a daily time. Logging a mood or writing a note
  cancels the corresponding reminder for today.
- **Weekly mood summary** opens the last seven days in Reports. Choose the weekday and time.
  Enable **Show private details** to include the count of days with a mood on the notification.

## Medication actions and privacy

**Taken** and **Skip** apply to one scheduled dose. The first response wins. Actions are queued
locally and imported when the phone app is open and unlocked. Changes then follow normal journal
sync and backup rules. The day shows a check for taken and × for skipped. Tap a dose to correct it.
**Snooze** schedules another alert without logging a dose. Snoozes expire at local midnight.
The phone only knows about changes from other devices after journal sync.

Notifications default to a medication number and dose position. Private details include medication
names and dose text, goal names and weekly counts. Check lock screen and watch notification
settings before enabling this. Anyone who can interact with the alert can respond without the app PIN.
Schedules and notification preferences stay on the phone. The native scheduler stores its plan
and pending actions in the app's no-backup directory. It never receives note contents or mood values.

## Before release

Test Android notification access, exact alarm access, reboot, battery restrictions and mirroring
on paired hardware. Use a test entry. Confirm that a watch response dismisses the phone alert,
that reopening the phone imports one response and that changing the schedule cancels old alerts.
