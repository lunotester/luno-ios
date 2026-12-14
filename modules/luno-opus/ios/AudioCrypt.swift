// A gyorsítótárazott hang titkosítása (ugyanaz a formátum, mint a Windows appban, ezért a méret ~0,03%-kal nő):
//   fejléc (24 bájt): "LUNC" | 1 | 0,0,0 | salt(16)
//   blokkok: 64 KB nyílt szöveg -> 64 KB titkosított + 16 bájt AES-GCM tag (az utolsó blokk rövidebb)
// Fájlkulcs = HKDF-SHA256(mesterkulcs, salt, "luno-media-v1"); a blokk nonce-a a sorszáma. A mesterkulcs eszközönként egyedi,
// véletlen, a Keychainben él (csak első feloldás után, csak ezen az eszközön, mentésbe nem kerül). Kulcs nélkül a fájl értelmezhetetlen.
import Foundation
import CryptoKit
import Security

enum CryptError: Error { case truncated, badFile }

enum AudioCrypt {
    static let magic: [UInt8] = Array("LUNC".utf8)
    static let headerSize = 24
    static let block = 64 * 1024
    static let tag = 16
    static let stride = block + tag

    private static let lock = NSLock()
    private static var cached: SymmetricKey?
    /// true, ha ebben a futásban készült új mesterkulcs (a régi titkosított fájlok ekkor használhatatlanok)
    private(set) static var freshKey = false

    static func masterKey() -> SymmetricKey? {
        lock.lock(); defer { lock.unlock() }
        if let k = cached { return k }
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "hu.tryluno.media",
            kSecAttrAccount as String: "master",
        ]
        var query = base
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        if SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let d = out as? Data, d.count == 32 {
            cached = SymmetricKey(data: d)
            return cached
        }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, 32, &bytes) == errSecSuccess else { return nil }
        let data = Data(bytes)
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemDelete(base as CFDictionary)
        guard SecItemAdd(add as CFDictionary, nil) == errSecSuccess else { return nil }   // nincs Keychain: nincs gyorsítótár is (nyíltan nem mentünk)
        freshKey = true
        cached = SymmetricKey(data: data)
        return cached
    }

    static func fileKey(master: SymmetricKey, salt: Data) -> SymmetricKey {
        return HKDF<SHA256>.deriveKey(inputKeyMaterial: master, salt: salt, info: Data("luno-media-v1".utf8), outputByteCount: 32)
    }

    static func nonce(_ i: UInt64) throws -> AES.GCM.Nonce {
        var d = Data(count: 12)
        var be = i.bigEndian
        withUnsafeBytes(of: &be) { d.replaceSubrange(4..<12, with: $0) }
        return try AES.GCM.Nonce(data: d)
    }
}

/// Folyamatos titkosító: update() a hálózatról érkező nyílt darabokat kapja, a kimenet a lemezre írandó; finish() zár.
final class BlockEncryptor {
    private let key: SymmetricKey
    private let salt: Data
    private var pending = Data()
    private var index: UInt64 = 0
    private var started = false

    init?() {
        guard let m = AudioCrypt.masterKey() else { return nil }
        var s = [UInt8](repeating: 0, count: 16)
        guard SecRandomCopyBytes(kSecRandomDefault, 16, &s) == errSecSuccess else { return nil }
        let saltData = Data(s)
        salt = saltData
        key = AudioCrypt.fileKey(master: m, salt: saltData)
    }

    private func seal(_ plain: Data) throws -> Data {
        let box = try AES.GCM.seal(plain, using: key, nonce: AudioCrypt.nonce(index))
        index += 1
        return box.ciphertext + box.tag
    }
    private func head() -> Data {
        if started { return Data() }
        started = true
        return Data(AudioCrypt.magic + [1, 0, 0, 0]) + salt
    }

    func update(_ chunk: Data) throws -> Data {
        var out = head()
        pending.append(chunk)
        while pending.count >= AudioCrypt.block {
            out.append(try seal(Data(pending.prefix(AudioCrypt.block))))
            pending = Data(pending.dropFirst(AudioCrypt.block))
        }
        return out
    }

    func finish() throws -> Data {
        var out = head()
        if !pending.isEmpty { out.append(try seal(pending)) }
        pending = Data()
        return out
    }
}

/// Titkosított gyorsítótár-fájl olvasása blokkonként (a fejlécet és az első blokk hitelességét a létrehozás ellenőrzi).
final class BlockDecryptor {
    private let handle: FileHandle
    private let key: SymmetricKey
    private var index: UInt64 = 0

    init?(url: URL) {
        guard let m = AudioCrypt.masterKey(), let h = try? FileHandle(forReadingFrom: url) else { return nil }
        guard let head = try? h.read(upToCount: AudioCrypt.headerSize), head.count == AudioCrypt.headerSize,
              Array(head.prefix(4)) == AudioCrypt.magic else { _ = try? h.close(); return nil }
        handle = h
        key = AudioCrypt.fileKey(master: m, salt: head.subdata(in: 8..<24))
    }

    func close() { _ = try? handle.close() }

    /// Legfeljebb `n` blokk visszafejtve; nil a fájl végén. Hamis / sérült adatnál hibát dob.
    func read(blocks n: Int) throws -> Data? {
        var raw = Data()
        let want = n * AudioCrypt.stride
        while raw.count < want {
            guard let part = try handle.read(upToCount: want - raw.count), !part.isEmpty else { break }
            raw.append(part)
        }
        if raw.isEmpty { return nil }
        var out = Data()
        var off = 0
        while off < raw.count {
            let len = min(AudioCrypt.stride, raw.count - off)
            if len <= AudioCrypt.tag { throw CryptError.truncated }
            let chunk = raw.subdata(in: off..<(off + len))
            let ct = chunk.prefix(len - AudioCrypt.tag), tg = chunk.suffix(AudioCrypt.tag)
            let box = try AES.GCM.SealedBox(nonce: AudioCrypt.nonce(index), ciphertext: ct, tag: tg)
            out.append(try AES.GCM.open(box, using: key))
            index += 1
            off += len
        }
        return out
    }
}
