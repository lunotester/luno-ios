// Ogg Opus: lapok -> Opus csomagok (demuxer) és csomagok -> PCM (Apple AudioToolbox Opus dekóder, AVAudioConverter).
// Csak Foundation + AVFoundation: az Expo-tól független, ezért a CI-ben önállóan is tesztelhető (selftest/main.swift).
import Foundation
import AVFoundation
import AudioToolbox

public let opusSampleRate = 48000.0
public let opusFrameSamples = 960   // 20 ms @ 48 kHz: ennyi a Luno katalógus minden csomagja (ffmpeg / libopus alapbeállítás)

public final class OggOpusDemuxer {
    public struct Head {
        public var channels: Int
        public var preSkip: Int
    }

    public private(set) var head: Head?
    public private(set) var packets: [Data] = []
    /// starts[i]: az i. csomag első mintájának helye (48 kHz, a pre-skip is benne van)
    public private(set) var starts: [Int] = []
    public private(set) var totalSamples = 0
    public private(set) var lastGranule: Int64 = -1
    public private(set) var failed: String?

    private var buf = [UInt8]()
    private var partial = [UInt8]()
    private var packetNo = 0

    public init() {}

    /// Beérkező bájtok (a hálózatról, tetszőleges darabokban)
    public func append(_ data: Data) {
        if failed != nil { return }
        buf.append(contentsOf: data)
        var pos = 0
        while true {
            let avail = buf.count - pos
            if avail < 27 { break }
            if buf[pos] != 0x4F || buf[pos + 1] != 0x67 || buf[pos + 2] != 0x67 || buf[pos + 3] != 0x53 {
                pos += 1          // nem "OggS": újraszinkronizálás
                continue
            }
            let nseg = Int(buf[pos + 26])
            if avail < 27 + nseg { break }
            var payload = 0
            for i in 0..<nseg { payload += Int(buf[pos + 27 + i]) }
            let total = 27 + nseg + payload
            if avail < total { break }
            let flags = buf[pos + 5]
            var gran: Int64 = 0
            for i in 0..<8 { gran |= Int64(buf[pos + 6 + i]) << Int64(8 * i) }
            var offset = pos + 27 + nseg
            if (flags & 0x01) == 0 { partial.removeAll(keepingCapacity: true) }   // nem folytatólagos lap
            for i in 0..<nseg {
                let len = Int(buf[pos + 27 + i])
                partial.append(contentsOf: buf[offset..<(offset + len)])
                offset += len
                if len < 255 {
                    handlePacket(partial)
                    partial.removeAll(keepingCapacity: true)
                }
            }
            if gran >= 0 { lastGranule = gran }
            pos += total
        }
        if pos > 0 { buf.removeFirst(pos) }
    }

    private func handlePacket(_ p: [UInt8]) {
        packetNo += 1
        if packetNo == 1 {
            let magic: [UInt8] = Array("OpusHead".utf8)
            if p.count < 19 || Array(p[0..<8]) != magic { failed = "nem Opus adatfolyam"; return }
            let ch = Int(p[9])
            let pre = Int(p[10]) | (Int(p[11]) << 8)
            let mapping = p[18]
            if mapping != 0 || ch < 1 || ch > 2 { failed = "nem támogatott csatornakiosztás"; return }
            head = Head(channels: ch, preSkip: pre)
            return
        }
        if packetNo == 2 { return }        // OpusTags
        let n = OggOpusDemuxer.samples(in: p)
        if n <= 0 { return }
        if n != opusFrameSamples { failed = "nem támogatott keretméret (\(n))"; return }
        starts.append(totalSamples)
        packets.append(Data(p))
        totalSamples += n
    }

    /// Egy Opus csomag hossza mintában (48 kHz), a TOC bájt alapján
    public static func samples(in p: [UInt8]) -> Int {
        guard let toc = p.first else { return 0 }
        let config = Int(toc >> 3)
        var frame = 0
        if config < 12 {
            let sizes = [480, 960, 1920, 2880]
            frame = sizes[config & 3]
        } else if config < 16 {
            frame = (config & 1) == 0 ? 480 : 960
        } else {
            let sizes = [120, 240, 480, 960]
            frame = sizes[config & 3]
        }
        let code = Int(toc & 3)
        var count = 1
        if code == 1 || code == 2 {
            count = 2
        } else if code == 3 {
            if p.count < 2 { return 0 }
            count = Int(p[1] & 0x3F)
        }
        return frame * count
    }

    /// Az a csomag, amelyik a megadott mintát (pre-skip nélküli idővonal) tartalmazza
    public func packetIndex(forSample sample: Int) -> Int {
        guard !starts.isEmpty else { return 0 }
        var lo = 0
        var hi = starts.count - 1
        var found = 0
        while lo <= hi {
            let mid = (lo + hi) / 2
            if starts[mid] <= sample { found = mid; lo = mid + 1 } else { hi = mid - 1 }
        }
        return found
    }
}

private final class SuppliedFlag: @unchecked Sendable { var value = false }

public enum OpusDecodeError: Error {
    case unavailable
    case convert(String)
}

/// Opus csomagok -> lebegőpontos PCM. A kovertert a lejátszás során megtartjuk (az Opus dekóder állapota folytonos).
public final class OpusPCMDecoder {
    public let channels: Int
    public let pcmFormat: AVAudioFormat
    private let opusFormat: AVAudioFormat
    private let converter: AVAudioConverter

    public init?(channels: Int) {
        var asbd = AudioStreamBasicDescription(
            mSampleRate: opusSampleRate, mFormatID: kAudioFormatOpus, mFormatFlags: 0,
            mBytesPerPacket: 0, mFramesPerPacket: UInt32(opusFrameSamples), mBytesPerFrame: 0,
            mChannelsPerFrame: UInt32(channels), mBitsPerChannel: 0, mReserved: 0)
        guard let of = AVAudioFormat(streamDescription: &asbd) else { return nil }
        guard let pf = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: opusSampleRate, channels: AVAudioChannelCount(channels), interleaved: false) else { return nil }
        guard let cv = AVAudioConverter(from: of, to: pf) else { return nil }
        self.channels = channels
        self.opusFormat = of
        self.pcmFormat = pf
        self.converter = cv
    }

    /// Szétnézés: tud-e ez az eszköz Opust dekódolni (mono és sztereó)?
    public static func isSupported() -> Bool {
        return OpusPCMDecoder(channels: 2) != nil && OpusPCMDecoder(channels: 1) != nil
    }

    /// Tekerés után: a dekóder állapotának nullázása
    public func reset() { converter.reset() }

    public func decode(_ list: [Data]) throws -> AVAudioPCMBuffer {
        if list.isEmpty { throw OpusDecodeError.convert("üres csomaglista") }
        var maxSize = 1
        for p in list where p.count > maxSize { maxSize = p.count }
        let comp = AVAudioCompressedBuffer(format: opusFormat, packetCapacity: AVAudioPacketCount(list.count), maximumPacketSize: maxSize)
        guard let descs = comp.packetDescriptions else { throw OpusDecodeError.convert("nincs packetDescriptions") }
        var offset = 0
        for (i, p) in list.enumerated() {
            p.withUnsafeBytes { raw in
                if let base = raw.baseAddress { memcpy(comp.data + offset, base, p.count) }
            }
            descs[i] = AudioStreamPacketDescription(mStartOffset: Int64(offset), mVariableFramesInPacket: 0, mDataByteSize: UInt32(p.count))
            offset += p.count
        }
        comp.packetCount = AVAudioPacketCount(list.count)
        comp.byteLength = UInt32(offset)

        let capacity = AVAudioFrameCount(list.count * opusFrameSamples + opusFrameSamples)
        guard let out = AVAudioPCMBuffer(pcmFormat: pcmFormat, frameCapacity: capacity) else { throw OpusDecodeError.convert("nincs kimeneti puffer") }
        // referencia-doboz: az input blokk (Swift 6 SDK-ban @Sendable lehet) nem módosíthat rögzített `var`-t
        let supplied = SuppliedFlag()
        var err: NSError?
        let status = converter.convert(to: out, error: &err) { _, inStatus in
            if supplied.value {
                inStatus.pointee = .noDataNow
                return nil
            }
            supplied.value = true
            inStatus.pointee = .haveData
            return comp
        }
        if status == .error || err != nil {
            throw OpusDecodeError.convert(err?.localizedDescription ?? "ismeretlen hiba")
        }
        return out
    }
}
