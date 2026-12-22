# 22 Reminders

DailyBean asks once a day how it went. In a web app this needs a server, so it comes after sync.

## Why it needs a server

No browser lets a web app schedule a notification for later. A server has to send a push message at the chosen time. On iPhone, push only reaches apps that were added to the Home Screen (iOS 16.4 and later).

## Parts

1. A setting for the time, with the permission question only after the person turns it on.
2. A push subscription sent to the server, with time and timezone.
3. A job on the server that sends "How was your day?" at that time.
4. In the service worker: show the notification, and open today's entry on tap.
5. The same for medication times.

## Without a server

If you want something earlier, offer a calendar file (`.ics`) with a daily event, an alarm and a link to the app. The phone's calendar then does the reminding, also offline. It can't know whether the day is already logged.
