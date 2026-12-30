import SwiftUI
import WidgetKit

struct Checkin: TimelineEntry {
    let date = Date()
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Checkin { Checkin() }

    func getSnapshot(in context: Context, completion: @escaping (Checkin) -> Void) {
        completion(Checkin())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Checkin>) -> Void) {
        completion(Timeline(entries: [Checkin()], policy: .never))
    }
}

private let indonesian = Locale.preferredLanguages.first?.split(separator: "-").first == "id"

struct CheckinView: View {
    private let labels = indonesian
        ? ["sangat buruk", "buruk", "biasa saja", "baik", "sangat baik"]
        : ["awful", "bad", "okay", "good", "great"]
    private let paper = Color(red: 0.957, green: 0.957, blue: 0.984)

    private var content: some View {
        VStack(spacing: 12) {
            Text(indonesian ? "Bagaimana harimu?" : "How was your day?")
                .font(.headline)
                .foregroundColor(Color(red: 0.173, green: 0.184, blue: 0.388))
                .lineLimit(1).minimumScaleFactor(0.7)
            HStack(spacing: 4) {
                ForEach([5, 4, 3, 2, 1], id: \.self) { mood in
                    Link(destination: URL(string: "starmood://checkin/\(mood)")!) {
                        Image("bean\(mood)")
                            .resizable().scaledToFit()
                            .frame(maxWidth: .infinity, maxHeight: 60)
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
        StaticConfiguration(kind: "MoodWidget", provider: Provider()) { _ in CheckinView() }
            .configurationDisplayName("StarMood")
            .description(Text(indonesian ? "Pilih mood hari ini." : "Choose today’s mood."))
            .supportedFamilies([.systemMedium])
    }
}
