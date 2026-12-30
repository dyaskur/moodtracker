import SwiftUI
import WidgetKit

private enum WidgetStore {
    static let suiteName = "group.lc.gj.moodtracker"
    static let dateKey = "date"
    static let moodKey = "mood"

    static func dayKey(for date: Date, calendar: Calendar = .current) -> String {
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    static func nextMidnight(after date: Date, calendar: Calendar = .current) -> Date {
        let startOfToday = calendar.startOfDay(for: date)
        return calendar.date(byAdding: .day, value: 1, to: startOfToday) ?? date.addingTimeInterval(86_400)
    }

    static func current(for now: Date = Date(), calendar: Calendar = .current) -> Checkin {
        guard let defaults = UserDefaults(suiteName: suiteName) else {
            return Checkin(date: now, logged: false, shownMood: 0)
        }
        let savedDate = defaults.string(forKey: dateKey) ?? ""
        let logged = savedDate == dayKey(for: now, calendar: calendar)
        let savedMood = defaults.integer(forKey: moodKey)
        let shownMood = logged ? max(0, min(5, savedMood)) : 0
        return Checkin(date: now, logged: logged, shownMood: shownMood)
    }
}

struct Checkin: TimelineEntry {
    let date: Date
    let logged: Bool
    let shownMood: Int
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Checkin {
        Checkin(date: Date(), logged: false, shownMood: 0)
    }

    func getSnapshot(in context: Context, completion: @escaping (Checkin) -> Void) {
        if context.isPreview {
            completion(Checkin(date: Date(), logged: false, shownMood: 0))
        } else {
            completion(WidgetStore.current())
        }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Checkin>) -> Void) {
        let now = Date()
        let current = WidgetStore.current(for: now)
        if current.logged {
            let midnight = WidgetStore.nextMidnight(after: now)
            let tomorrow = Checkin(date: midnight, logged: false, shownMood: 0)
            completion(Timeline(entries: [current, tomorrow], policy: .after(midnight)))
        } else {
            completion(Timeline(entries: [current], policy: .never))
        }
    }
}

private func isIndonesian() -> Bool {
    guard let first = Locale.preferredLanguages.first else { return false }
    let lang = first.split(whereSeparator: { $0 == "-" || $0 == "_" }).first?.lowercased()
    return lang == "id" || lang == "in"
}

struct CheckinView: View {
    let entry: Checkin
    @Environment(\.colorScheme) private var colorScheme

    private var indonesian: Bool { isIndonesian() }
    private var labels: [String] {
        indonesian
            ? ["sangat buruk", "buruk", "biasa saja", "baik", "sangat baik"]
            : ["awful", "bad", "okay", "good", "great"]
    }
    private var title: String {
        if !entry.logged {
            return indonesian ? "Bagaimana harimu?" : "How was your day?"
        }
        if entry.shownMood == 0 {
            return indonesian ? "Sudah dicatat hari ini ✓" : "Logged today ✓"
        }
        let moodLabel = labels[entry.shownMood - 1]
        return indonesian ? "Hari ini: \(moodLabel)" : "Today: \(moodLabel)"
    }
    private var paper: Color {
        colorScheme == .dark
            ? Color(red: 0.11, green: 0.11, blue: 0.11)
            : Color(red: 0.95, green: 0.95, blue: 0.93)
    }
    private var ink: Color {
        colorScheme == .dark
            ? Color(red: 0.93, green: 0.93, blue: 0.92)
            : Color(red: 0.15, green: 0.22, blue: 0.15)
    }

    private var content: some View {
        VStack(spacing: 12) {
            Text(title)
                .font(.headline)
                .foregroundColor(ink)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            HStack(spacing: 4) {
                ForEach([5, 4, 3, 2, 1], id: \.self) { mood in
                    Link(destination: URL(string: "moodtracker://checkin/\(mood)")!) {
                        Image("bean\(mood)")
                            .resizable()
                            .scaledToFit()
                            .frame(maxWidth: .infinity, maxHeight: 60)
                            .opacity(entry.shownMood == 0 || entry.shownMood == mood ? 1.0 : 0.28)
                            .accessibilityLabel(Text(labels[mood - 1]))
                    }
                }
            }
        }
    }

    var body: some View {
        if #available(iOSApplicationExtension 17.0, *) {
            content.containerBackground(for: .widget) { paper }
        } else {
            content.padding().frame(maxWidth: .infinity, maxHeight: .infinity).background(paper)
        }
    }
}

@main
struct MoodWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MoodWidget", provider: Provider()) { entry in
            CheckinView(entry: entry)
        }
        .configurationDisplayName("MoodTracker")
        .description(Text(isIndonesian() ? "Pilih mood hari ini." : "Choose today’s mood."))
        .supportedFamilies([.systemMedium])
    }
}
