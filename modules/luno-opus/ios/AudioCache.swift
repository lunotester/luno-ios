// Hang-gyorsítótár az iPhone-on: a meghallgatott számok teljes Opus fájlja az app saját (sandbox) mappájába kerül,
// onnan offline is lejátszhatók. A fájlnév "<szám-azonosító>-<verzió>.opus" (a szerver ?v=... paramétere a verzió).
// A mappa az app tárolójában van (más app nem éri el), iCloud / iTunes mentésből kizárva.
import Foundation

enum AudioCache {
    static let prefix = "/media/audio/"

    /// A gyorsítótár mappája (létrehozza, ha kell).
    static func directory() -> URL? {
        let fm = FileManager.default
        guard var base = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        base.appendPathComponent("LunoAudio", isDirectory: true)
        if !fm.fileExists(atPath: base.path) {
            do { try fm.createDirectory(at: base, withIntermediateDirectories: true) } catch { return nil }
            var v = URLResourceValues()
            v.isExcludedFromBackup = true
            try? base.setResourceValues(v)
        }
        return base
    }

    /// "https://szerver/media/audio/12.opus?v=345" -> "12-345.opus"; minden más URL-t (helyi, idegen) nem cache-elünk.
    static func name(for url: URL) -> String? {
        guard let scheme = url.scheme, scheme.hasPrefix("http") else { return nil }
        let p = url.path
        guard p.hasPrefix(prefix), p.hasSuffix(".opus") else { return nil }
        let id = String(p.dropFirst(prefix.count).dropLast(".opus".count))
        guard !id.isEmpty, id.allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
        var v = "0"
        if let x = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "v" })?.value,
           !x.isEmpty, x.allSatisfy({ $0.isASCII && $0.isNumber }) { v = x }
        return "\(id)-\(v).opus"
    }

    private static func files(in dir: URL) -> [(url: URL, size: Int64, date: Date)] {
        let keys: [URLResourceKey] = [.fileSizeKey, .contentModificationDateKey]
        let list = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: keys)) ?? []
        return list.filter { $0.pathExtension == "opus" }.map { u in
            let r = try? u.resourceValues(forKeys: Set(keys))
            return (url: u, size: Int64(r?.fileSize ?? 0), date: r?.contentModificationDate ?? Date.distantPast)
        }
    }

    /// Összméret (bájt) és a gyorsítótárazott számok azonosítói.
    static func stats() -> (bytes: Double, ids: [Int]) {
        guard let dir = directory() else { return (0, []) }
        let f = files(in: dir)
        let ids = f.compactMap { Int($0.url.lastPathComponent.split(separator: "-").first ?? "") }
        return (Double(f.reduce(Int64(0)) { $0 + $1.size }), ids)
    }

    static func clear() {
        guard let dir = directory() else { return }
        let list = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        for u in list { try? FileManager.default.removeItem(at: u) }
    }

    /// Ugyanannak a számnak a régi verzióit törli (a friss megmarad).
    static func removeOldVersions(of file: URL) {
        let dir = file.deletingLastPathComponent()
        guard let id = file.lastPathComponent.split(separator: "-").first else { return }
        let list = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        for u in list where u.lastPathComponent != file.lastPathComponent && u.lastPathComponent.hasPrefix("\(id)-") && u.pathExtension == "opus" {
            try? FileManager.default.removeItem(at: u)
        }
    }

    /// A limit fölött a legrégebben használt fájlokat törli (a `keep` megmarad). limit = 0: korlátlan.
    static func evict(limit: Int64, keep: URL) {
        guard limit > 0, let dir = directory() else { return }
        var total: Int64 = 0
        let f = files(in: dir)
        for x in f { total += x.size }
        if total <= limit { return }
        for x in f.sorted(by: { $0.date < $1.date }) {
            if total <= Int64(Double(limit) * 0.9) { break }
            if x.url.lastPathComponent == keep.lastPathComponent { continue }
            try? FileManager.default.removeItem(at: x.url)
            total -= x.size
        }
    }

    /// A félbemaradt (.part) fájlok törlése induláskor.
    static func cleanParts() {
        guard let dir = directory() else { return }
        let list = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        for u in list where u.pathExtension == "part" { try? FileManager.default.removeItem(at: u) }
    }
}
