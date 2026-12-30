import Capacitor
import UIKit

class AppViewController: CAPBridgeViewController {
    /// Matches MoodTracker's --bg (#f2f3ed light, #1c1c1c dark) so safe areas and keyboard transitions never flash.
    static let appBackground = UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 28.0 / 255.0, green: 28.0 / 255.0, blue: 28.0 / 255.0, alpha: 1)
            : UIColor(red: 242.0 / 255.0, green: 243.0 / 255.0, blue: 237.0 / 255.0, alpha: 1)
    }

    private var currentTheme = "system"
    private var keyboardOverlap: CGFloat = 0
    private var keyboardObservers: [NSObjectProtocol] = []

    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(HomeWidgetPlugin())
        bridge?.registerPluginInstance(AppearancePlugin())
        webView?.backgroundColor = Self.appBackground
        webView?.scrollView.backgroundColor = Self.appBackground
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        let center = NotificationCenter.default
        keyboardObservers.append(
            center.addObserver(forName: UIResponder.keyboardWillChangeFrameNotification, object: nil, queue: .main) { [weak self] note in
                self?.handleKeyboard(note, hiding: false)
            }
        )
        keyboardObservers.append(
            center.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { [weak self] note in
                self?.handleKeyboard(note, hiding: true)
            }
        )
    }

    deinit {
        for observer in keyboardObservers {
            NotificationCenter.default.removeObserver(observer)
        }
    }

    override open func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        view.window?.backgroundColor = Self.appBackground
        applyTheme(currentTheme)
    }

    override open func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard keyboardOverlap > 0, let window = view.window else { return }
        let targetHeight = max(0, window.bounds.height - keyboardOverlap)
        if abs(view.frame.height - targetHeight) > 0.5 {
            view.frame = CGRect(x: window.bounds.minX, y: window.bounds.minY, width: window.bounds.width, height: targetHeight)
        }
    }

    /// CAPBridgeViewController reads UISupportedInterfaceOrientations only, missing the ~ipad portrait-upside-down entry.
    override open var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        if UIDevice.current.userInterfaceIdiom == .pad {
            return .all
        }
        return super.supportedInterfaceOrientations
    }

    func applyTheme(_ theme: String) {
        currentTheme = theme
        switch theme {
        case "dark":
            overrideUserInterfaceStyle = .dark
            view.window?.overrideUserInterfaceStyle = .dark
            setStatusBarStyle(.lightContent)
        case "light":
            overrideUserInterfaceStyle = .light
            view.window?.overrideUserInterfaceStyle = .light
            setStatusBarStyle(.darkContent)
        default:
            overrideUserInterfaceStyle = .unspecified
            view.window?.overrideUserInterfaceStyle = .unspecified
            setStatusBarStyle(.default)
        }
    }

    private func handleKeyboard(_ notification: Notification, hiding: Bool) {
        guard let window = view.window, let info = notification.userInfo else { return }

        let overlap: CGFloat
        if hiding {
            overlap = 0
        } else if let endFrame = info[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect {
            let kbInWindow = window.convert(endFrame, from: nil)
            // Ignore floating/undocked iPad keyboards that do not cover the bottom edge.
            let isDocked = kbInWindow.intersects(window.bounds) && kbInWindow.maxY >= window.bounds.maxY - 2
            overlap = isDocked ? max(0, window.bounds.maxY - kbInWindow.minY) : 0
        } else {
            overlap = 0
        }

        let changed = abs(overlap - keyboardOverlap) > 0.5
        let opening = overlap > 0 && (keyboardOverlap == 0 || changed)
        keyboardOverlap = overlap

        let duration = (info[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double) ?? 0.25
        let rawCurve = UInt((info[UIResponder.keyboardAnimationCurveUserInfoKey] as? Int) ?? UIView.AnimationCurve.easeInOut.rawValue)
        let options = UIView.AnimationOptions(rawValue: rawCurve << 16)
        let targetFrame = CGRect(x: window.bounds.minX, y: window.bounds.minY, width: window.bounds.width, height: max(0, window.bounds.height - overlap))

        UIView.animate(withDuration: duration, delay: 0, options: [options, .beginFromCurrentState]) {
            self.view.frame = targetFrame
            self.view.layoutIfNeeded()
        }

        let js = opening
            ? "document.documentElement.setAttribute('data-keyboard','');requestAnimationFrame(()=>document.activeElement?.scrollIntoView?.({block:'nearest'}))"
            : (overlap > 0
                ? "document.documentElement.setAttribute('data-keyboard','')"
                : "document.documentElement.removeAttribute('data-keyboard')")
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }
}
