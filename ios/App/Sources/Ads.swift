import AppTrackingTransparency
import GoogleMobileAds
import UIKit
import UserMessagingPlatform

/// Interstitial ads between turns (AdMob). The page decides when (design/store.js); this side asks for
/// consent first (Google's form, shown where the law requires it, then Apple's tracking question),
/// keeps one ad loaded and shows it on request.
/// The app id is GADApplicationIdentifier and the ad unit FCInterstitialUnit in Info.plist.
@MainActor
final class Ads: NSObject, FullScreenContentDelegate {
    static let shared = Ads()

    /// Messages to the page: { t: "ad", state: "shown" | "closed" | "none" } and { t: "privacy", required }
    var send: (([String: Any]) -> Void)?
    weak var host: UIViewController?

    private var started = false
    private var sdkReady = false
    private var loading = false
    private var ad: InterstitialAd?

    private var unitID: String { (Bundle.main.object(forInfoDictionaryKey: "FCInterstitialUnit") as? String) ?? "" }

    /// The first game of a session asks for this, long before the first ad is due
    func prepare() {
        guard !started else { load(); return }
        started = true
        let parameters = RequestParameters()
        ConsentInformation.shared.requestConsentInfoUpdate(with: parameters) { [weak self] _ in
            Task { @MainActor in
                guard let self = self else { return }
                ConsentForm.loadAndPresentIfRequired(from: self.host) { _ in
                    Task { @MainActor in self.afterConsent() }
                }
            }
        }
    }

    private func afterConsent() {
        send?(["t": "privacy", "required": ConsentInformation.shared.privacyOptionsRequirementStatus == .required])
        guard ConsentInformation.shared.canRequestAds else { return }
        let start = { [weak self] in
            MobileAds.shared.start { _ in
                Task { @MainActor in
                    self?.sdkReady = true
                    self?.load()
                }
            }
        }
        if #available(iOS 14.5, *), ATTrackingManager.trackingAuthorizationStatus == .notDetermined {
            ATTrackingManager.requestTrackingAuthorization { _ in Task { @MainActor in start() } }
        } else {
            start()
        }
    }

    private func load() {
        guard sdkReady, ad == nil, !loading, !unitID.isEmpty, ConsentInformation.shared.canRequestAds else { return }
        loading = true
        InterstitialAd.load(with: unitID, request: Request()) { [weak self] ad, _ in
            Task { @MainActor in
                guard let self = self else { return }
                self.loading = false
                self.ad = ad
                ad?.fullScreenContentDelegate = self
            }
        }
    }

    /// Shows the loaded ad; without one the turn simply goes on
    func show() {
        guard !Store.shared.premium, !Store.shared.noads, let ad = ad, let host = host else {
            send?(["t": "ad", "state": "none"])
            load()
            return
        }
        ad.present(from: host)
    }

    /// Google's form for changing the consent, which the settings offer where it is required
    func privacyOptions() {
        ConsentForm.presentPrivacyOptionsForm(from: host) { [weak self] _ in
            Task { @MainActor in self?.afterConsent() }
        }
    }

    nonisolated func adWillPresentFullScreenContent(_ ad: FullScreenPresentingAd) {
        Task { @MainActor in self.send?(["t": "ad", "state": "shown"]) }
    }

    nonisolated func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        Task { @MainActor in
            self.ad = nil
            self.send?(["t": "ad", "state": "closed"])
            self.load()
        }
    }

    nonisolated func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        Task { @MainActor in
            self.ad = nil
            self.send?(["t": "ad", "state": "none"])
            self.load()
        }
    }
}
