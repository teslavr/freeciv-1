import Foundation
import StoreKit
import UIKit

/// The one purchase on sale, bought once (StoreKit 2): the full version, "premium" to the page.
/// Version 1.0 also sold "noads"; it is no longer offered but still counts for whoever owns it.
/// In App Store Connect the ids are the bundle id with ".premium" and ".noads" appended.
/// The page decides what they unlock (design/store.js).
@MainActor
final class Store {
    static let shared = Store()

    /// Messages to the page: { t: "ent" | "products" | "bought" | "failed", ... }
    var send: (([String: Any]) -> Void)?

    private let ids: [String: String]
    private let onSale: [String]
    private var products: [String: Product] = [:]
    private var updates: Task<Void, Never>?
    private(set) var premium = UserDefaults.standard.bool(forKey: "store.premium")
    private(set) var noads = UserDefaults.standard.bool(forKey: "store.noads")

    private init() {
        let bundle = Bundle.main.bundleIdentifier ?? "app"
        ids = ["premium": bundle + ".premium", "noads": bundle + ".noads"]
        onSale = [bundle + ".premium"]
        // Purchases made elsewhere (another device, Ask to Buy, a refund) arrive here
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let transaction) = result { await transaction.finish() }
                await self?.refresh()
            }
        }
    }

    private func key(of productID: String) -> String? { ids.first { $0.value == productID }?.key }

    /// The page has loaded: it gets the purchases and the prices
    func hello() async {
        sendEntitlements()
        await refresh()
        await loadProducts()
    }

    private func loadProducts() async {
        guard products.count < onSale.count else { sendPrices(); return }
        if let list = try? await Product.products(for: onSale) {
            for product in list { if let k = key(of: product.id) { products[k] = product } }
        }
        sendPrices()
    }

    private func sendPrices() {
        send?(["t": "products", "prices": products.mapValues { $0.displayPrice }])
    }

    /// What the player owns now, from StoreKit's own records (they work offline too)
    func refresh(restored: Bool = false) async {
        var p = false, n = false
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result, transaction.revocationDate == nil else { continue }
            if transaction.productID == ids["premium"] { p = true }
            if transaction.productID == ids["noads"] { n = true }
        }
        premium = p
        noads = n
        UserDefaults.standard.set(p, forKey: "store.premium")
        UserDefaults.standard.set(n, forKey: "store.noads")
        sendEntitlements(restored: restored)
    }

    private func sendEntitlements(restored: Bool = false) {
        var m: [String: Any] = ["t": "ent", "premium": premium, "noads": noads]
        if restored { m["restored"] = 1 }
        send?(m)
    }

    func buy(_ key: String) async {
        await loadProducts()
        guard let product = products[key] else {
            send?(["t": "failed", "id": key, "why": "unavailable"])
            return
        }
        do {
            switch try await product.purchase() {
            case .success(let verification):
                guard case .verified(let transaction) = verification else {
                    send?(["t": "failed", "id": key, "why": "unverified"])
                    return
                }
                await transaction.finish()
                await refresh()
                send?(["t": "bought", "id": key])
            case .userCancelled:
                send?(["t": "failed", "id": key, "why": "cancelled"])
            case .pending:
                // Ask to Buy or a payment check: the purchase arrives later through Transaction.updates
                send?(["t": "failed", "id": key, "why": "pending"])
            @unknown default:
                send?(["t": "failed", "id": key, "why": "unknown"])
            }
        } catch {
            send?(["t": "failed", "id": key, "why": "error"])
        }
    }

    func restore() async {
        try? await AppStore.sync()
        await refresh(restored: true)
    }

    /// The system's rating window; Apple decides whether it really appears (at most three times a year)
    func requestReview(in scene: UIWindowScene?) {
        guard let scene = scene else { return }
        if #available(iOS 16.0, *) {
            AppStore.requestReview(in: scene)
        } else {
            SKStoreReviewController.requestReview(in: scene)
        }
    }

    /// The App Store page for writing a review, once the app has an id there (FCAppStoreID in Info.plist)
    func openWriteReview(in scene: UIWindowScene?) {
        let id = (Bundle.main.object(forInfoDictionaryKey: "FCAppStoreID") as? String) ?? ""
        if !id.isEmpty, let url = URL(string: "https://apps.apple.com/app/id\(id)?action=write-review") {
            UIApplication.shared.open(url)
        } else {
            requestReview(in: scene)
        }
    }
}
