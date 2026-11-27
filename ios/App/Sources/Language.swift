import Foundation

/// The interface languages; Russian is the source of the page, English the source of Freeciv
enum Language {
    static let all = ["ru", "en", "de", "fr", "es", "pt", "it", "pl", "uk", "tr", "id", "ja", "ko", "zh"]
    private static let key = "lang"

    /// The stored choice, or else the system language when the game speaks it, or else English
    static func pick() -> String {
        if let stored = UserDefaults.standard.string(forKey: key), all.contains(stored) {
            return stored
        }
        for id in Locale.preferredLanguages {
            let parts = id.split(separator: "-").map(String.init)
            let code = parts[0]
            if code == "zh" {
                // Only Simplified Chinese: zh-Hans, or zh-CN / zh-SG with no script
                if parts.contains("Hans") || (!parts.contains("Hant") && (parts.count == 1 || parts.contains("CN") || parts.contains("SG"))) {
                    return "zh"
                }
                continue
            }
            if all.contains(code) {
                return code
            }
        }
        return "en"
    }

    static func store(_ code: String) {
        UserDefaults.standard.set(code, forKey: key)
    }

    /// What Freeciv's gettext needs for a language: LANGUAGE and the locale for LANG
    static func freecivLocale(_ code: String) -> (language: String, lang: String) {
        switch code {
        case "ru": return ("ru", "ru_RU")
        case "de": return ("de", "de_DE")
        case "fr": return ("fr", "fr_FR")
        case "es": return ("es", "es_ES")
        case "pt": return ("pt_BR", "pt_BR")
        case "it": return ("it", "it_IT")
        case "pl": return ("pl", "pl_PL")
        case "uk": return ("uk", "uk_UA")
        case "tr": return ("tr", "tr_TR")
        case "id": return ("id", "id_ID")
        case "ja": return ("ja", "ja_JP")
        case "ko": return ("ko", "ko_KR")
        case "zh": return ("zh_CN", "zh_CN")
        // Freeciv's own strings are English, so English needs no catalog
        default: return ("en", "en_US")
        }
    }
}
