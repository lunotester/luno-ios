// Önálló önteszt (a CI futtatja macOS-en): a demuxer + az Apple Opus dekóder tényleg helyes hangot ad-e?
// Használat: swiftc -O -o opus-selftest ios/OggOpus.swift selftest/main.swift && ./opus-selftest selftest/sine440.opus
import Foundation
import AVFoundation

func fail(_ m: String, _ code: Int32) -> Never { print("SELFTEST FAIL: \(m)"); exit(code) }

guard CommandLine.arguments.count > 1, let data = try? Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])) else { fail("nincs bemeneti fájl", 9) }

// 1) demux: szándékosan szabálytalan darabokban (mint a hálózaton)
let d = OggOpusDemuxer()
var i = 0
let step = 1777
while i < data.count {
    d.append(data.subdata(in: i..<min(i + step, data.count)))
    i += step
}
if let f = d.failed { fail("demux: \(f)", 1) }
guard let head = d.head else { fail("nincs OpusHead", 1) }
print("csatorna \(head.channels), pre-skip \(head.preSkip), csomag \(d.packets.count), minta \(d.totalSamples)")
if d.packets.count < 100 { fail("túl kevés csomag", 1) }

// 2) dekódolás az elejétől
guard let dec = OpusPCMDecoder(channels: head.channels) else { fail("az Apple Opus dekóder nem elérhető", 2) }
func analyze(from start: Int) -> (frames: Int, rms: Double, zc: Int) {
    var frames = 0
    var zc = 0
    var sumSq = 0.0
    var prev: Float = 0
    var idx = start
    while idx < d.packets.count {
        let n = min(12, d.packets.count - idx)
        guard let pcm = try? dec.decode(Array(d.packets[idx..<(idx + n)])), let ch0 = pcm.floatChannelData?[0] else { fail("dekódolási hiba", 3) }
        idx += n
        for k in 0..<Int(pcm.frameLength) {
            let v = ch0[k]
            sumSq += Double(v * v)
            if (prev < 0) != (v < 0) { zc += 1 }
            prev = v
        }
        frames += Int(pcm.frameLength)
    }
    return (frames, frames > 0 ? (sumSq / Double(frames)).squareRoot() : 0, zc)
}
let a = analyze(from: 0)
print("teljes dekódolás: minta \(a.frames), rms \(a.rms), nullátmenet \(a.zc)")
if a.frames != d.totalSamples { print("FIGYELEM: a dekódolt minták száma eltér (\(a.frames) != \(d.totalSamples), különbség \(d.totalSamples - a.frames))") }
if a.rms < 0.05 || a.rms > 0.15 { fail("a hang szintje nem stimmel (rms \(a.rms)) – csend vagy zaj?", 5) }
if a.zc < 2300 || a.zc > 2900 { fail("a hang frekvenciája nem stimmel (nullátmenet \(a.zc), várt ~2640 a 440 Hz-es, 3 mp-es szinuszhoz)", 6) }

// 3) tekerés: nullázott dekóder + előgörgetés után a közepétől is jó hangnak kell jönnie
dec.reset()
let mid = analyze(from: 60)
print("tekerés után (60. csomagtól): minta \(mid.frames), rms \(mid.rms), nullátmenet \(mid.zc)")
if mid.rms < 0.05 || mid.rms > 0.15 { fail("tekerés után a hang szintje nem stimmel", 7) }

print("SELFTEST PASS")
