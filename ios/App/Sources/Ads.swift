import Appodeal
import AppTrackingTransparency
import StackConsentManager
import UIKit
import UserMessagingPlatform

/// Interstitial ads between turns. Appodeal asks several ad networks (AdMob is one of them) and takes the
/// best offer. The page decides when to show (design/store.js); this side asks for consent first (Google's
/// form through Appodeal's consent manager, only where the law requires it, then Apple's tracking
/// question). After that the SDK keeps an ad loaded by itself and replaces one that is shown or expired.
/// The app key is AppodealAppKey in Info.plist; GADApplicationIdentifier stays for the AdMob adapter.
@MainActor
final class Ads: NSObject {
    static let shared = Ads()

    /// Messages to the page: { t: "ad", state: "shown" | "closed" | "none" } and { t: "privacy", required }
    var send: (([String: Any]) -> Void)?
    weak var host: UIViewController?

    private var asked = false
    private var sdkStarted = false

    private let appKey = (Bundle.main.object(forInfoDictionaryKey: "AppodealAppKey") as? String) ?? ""
    private var consent: ConsentManager { ConsentManager.shared }

    /// The first turn of a session asks for this, long before the first ad is due
    func prepare() {
        guard !asked, !appKey.isEmpty, host != nil else { return }
        asked = true
        let parameters = ConsentUpdateRequestParameters(
            appKey: appKey, mediationSdkName: "Appodeal", mediationSdkVersion: Appodeal.getVersion(), COPPA: false)
        Task { [weak self] in
            guard let self = self else { return }
            // Without a connection both calls fail and the answer kept from an earlier session decides
            try? await self.consent.requestConsentInfoUpdate(parameters: parameters)
            if let host = self.host { try? await self.consent.loadAndPresentIfNeeded(rootViewController: host) }
            await self.afterConsent()
        }
    }

    private func afterConsent() async {
        send?(["t": "privacy", "required": consent.privacyOptionsRequirementStatus == .required])
        // Appodeal's manager still says "required" right after the player answers Google's form;
        // Google's own state knows the answer at once
        guard consent.status == .obtained || consent.status == .notRequired
                || ConsentInformation.shared.canRequestAds else {
            // No answer yet (offline, or the form did not load): the next turn that wants an ad asks again
            asked = false
            return
        }
        guard !sdkStarted else { return }
        sdkStarted = true
        if ATTrackingManager.trackingAuthorizationStatus == .notDetermined, !declinedConsent {
            _ = await ATTrackingManager.requestTrackingAuthorization()
        }
        #if DEBUG
        // Test ads always fill and do not count as real traffic
        Appodeal.setTestingEnabled(true)
        Appodeal.setLogLevel(.debug)
        #endif
        Appodeal.setInterstitialDelegate(self)
        Appodeal.initialize(withApiKey: appKey, types: .interstitial)
    }

    /// The form keeps the answer under the standard IAB TCF keys. A player who refused storage on the
    /// device (purpose 1) has said no; Apple's tracking question right after that would only annoy.
    private var declinedConsent: Bool {
        let defaults = UserDefaults.standard
        guard defaults.integer(forKey: "IABTCF_gdprApplies") == 1 else { return false }
        return defaults.string(forKey: "IABTCF_PurposeConsents")?.first != "1"
    }

    /// Shows the loaded ad; without one the turn simply goes on
    func show() {
        guard !Store.shared.premium, !Store.shared.noads, let host = host, host.presentedViewController == nil,
              sdkStarted, Appodeal.isReadyForShow(with: .interstitial),
              Appodeal.showAd(.interstitial, rootViewController: host) else {
            send?(["t": "ad", "state": "none"])
            prepare()
            return
        }
    }

    /// The form for changing the consent, which the settings offer where it is required
    func privacyOptions() {
        guard let host = host else { return }
        Task { [weak self] in
            guard let self = self else { return }
            try? await self.consent.showPrivacyOptionsForm(rootViewController: host)
            await self.afterConsent()
        }
    }
}

extension Ads: AppodealInterstitialDelegate {
    nonisolated func interstitialWillPresent() {
        Task { @MainActor in self.send?(["t": "ad", "state": "shown"]) }
    }

    nonisolated func interstitialDidDismiss() {
        Task { @MainActor in self.send?(["t": "ad", "state": "closed"]) }
    }

    nonisolated func interstitialDidFailToPresent() {
        Task { @MainActor in self.send?(["t": "ad", "state": "none"]) }
    }
}
