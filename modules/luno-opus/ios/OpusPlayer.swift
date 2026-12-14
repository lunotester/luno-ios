// Ogg Opus lejátszó: HTTP-n érkező folyamot (streaming) bont és dekódol, AVAudioEngine-nel játszik.
//  • közben letöltés + dekódolás: a lejátszás az első ~240 ms után indul, nem kell megvárni a teljes fájlt
//  • tekerés: a csomagok (20 ms) idővonalán, a már letöltött részen belül azonnal; a még nem letöltött résznél vár az adatra
//  • zárolt képernyő: MPNowPlayingInfoCenter + MPRemoteCommandCenter (lejátszás/szünet/következő/előző/tekerés)
import Foundation
import AVFoundation
import MediaPlayer
import UIKit

public final class OpusPlayer: NSObject, URLSessionDataDelegate {
    public typealias Emit = (String, [String: Any]) -> Void

    private let emit: Emit
    private let q = DispatchQueue(label: "hu.tryluno.opus.player")
    private let engine = AVAudioEngine()
    private let node = AVAudioPlayerNode()
    private var attached = false
    private var engineChannels = 0
    private var urlSession: URLSession!
    private var task: URLSessionDataTask?
    private var timer: DispatchSourceTimer?
    private var artwork: MPMediaItemArtwork?

    // lejátszási állapot (csak a q sorban érhető el)
    private var gen = 0                     // minden betöltés / tekerés új generáció (a régi puffer-visszahívásokat eldobjuk)
    private var demux = OggOpusDemuxer()
    private var decoder: OpusPCMDecoder?
    private var finished = false            // a letöltés befejeződött
    private var cursor = 0                  // a következő dekódolandó csomag
    private var pendingSkip = 0             // a következő kimenetből eldobandó minták (pre-skip, tekerés utáni előgörgetés)
    private var baseSeconds = 0.0           // a node idővonalának nulla pontja a számban
    private var frozenPos = 0.0             // pozíció, amikor nem játszik
    private var scheduled = 0               // a node-nak átadott, még le nem játszott darabok
    private var wantPlay = false
    private var playing = false
    private var buffering = true
    private var ended = false
    private var durationSec = 0.0
    private var seekTarget: Int?            // tekerés / indítási pozíció (minta), amíg nincs elég adat hozzá
    private var meta: [String: Any] = [:]

    // gyorsítótár (csak a q sorban): a hálózati folyam párhuzamosan fájlba is íródik, a következő lejátszás már a lemezről megy
    private var cacheOn = false
    private var cacheLimit: Int64 = 0       // bájt, 0 = korlátlan
    private var writer: FileHandle?
    private var writerPart: URL?
    private var writerFinal: URL?
    private var writerBytes: Int64 = 0
    private var encryptor: BlockEncryptor?
    private var feedToken = 0                // a fájlból betáplálás érvényessége (minden betöltés / leállítás új értéket ad)
    private let feedQ = DispatchQueue(label: "hu.tryluno.opus.feed", qos: .userInitiated)
    private var writerExpected: Int64 = 0
    private var remoteReady = false
    private var gain: Float = 1           // hangerő-kiegyenlítés (0..1)

    private let chunkPackets = 12           // 12 x 20 ms = 240 ms egy darab
    private let maxAhead = 12               // legfeljebb ~2,9 mp előre dekódolva

    public init(emit: @escaping Emit) {
        self.emit = emit
        super.init()
        let cfg = URLSessionConfiguration.default
        cfg.requestCachePolicy = .useProtocolCachePolicy
        cfg.timeoutIntervalForRequest = 30
        urlSession = URLSession(configuration: cfg, delegate: self, delegateQueue: nil)
        observeSession()
    }

    public static func isSupported() -> Bool { return OpusPCMDecoder.isSupported() }

    // MARK: - gyorsítótár

    /// Be/ki: kikapcsolva a lejátszó nem olvas és nem ír a gyorsítótárba (csak a hálózatról streamel).
    public func setCache(enabled: Bool, limitBytes: Int64) {
        q.async {
            self.cacheOn = enabled
            self.cacheLimit = max(0, limitBytes)
            if !enabled { self.closeWriter(commit: false) }
        }
    }

    private func closeWriter(commit: Bool) {
        guard let h = writer else { return }
        var ok = commit
        if ok, let enc = encryptor {
            do { try h.write(contentsOf: try enc.finish()) } catch { ok = false }   // az utolsó (rövidebb) blokk + lezárás
        }
        _ = try? h.close()
        if let part = writerPart, let final = writerFinal {
            let fm = FileManager.default
            if ok {
                try? fm.removeItem(at: final)
                if (try? fm.moveItem(at: part, to: final)) != nil {
                    AudioCache.removeOldVersions(of: final)
                    AudioCache.evict(limit: cacheLimit, keep: final)
                } else { try? fm.removeItem(at: part) }
            } else { try? fm.removeItem(at: part) }
        }
        writer = nil; writerPart = nil; writerFinal = nil; encryptor = nil; writerBytes = 0; writerExpected = 0
    }

    private enum Source { case network(URLRequest), file(BlockDecryptor, Data) }

    /// Forrás: ha a szám már a lemezen van (és a titkosított fájl hiteles), onnan olvassuk (offline is megy);
    /// különben hálózat, közben titkosított másolat készül. Kulcs (Keychain) nélkül nincs gyorsítótár: nyíltan sosem mentünk.
    private func makeSource(for url: URL) -> Source {
        closeWriter(commit: false)
        guard cacheOn, let name = AudioCache.name(for: url), let dir = AudioCache.directory(), AudioCrypt.masterKey() != nil else { return .network(URLRequest(url: url)) }
        let final = dir.appendingPathComponent(name)
        let fm = FileManager.default
        if fm.fileExists(atPath: final.path) {
            if let dec = BlockDecryptor(url: final), let first = try? dec.read(blocks: 1) {
                try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: final.path)   // LRU: a most hallgatott marad meg legtovább
                return .file(dec, first)
            }
            try? fm.removeItem(at: final)   // sérült / más kulccsal készült fájl: újratöltjük
        }
        let part = dir.appendingPathComponent(name + ".part")
        try? fm.removeItem(at: part)
        if let enc = BlockEncryptor(), fm.createFile(atPath: part.path, contents: nil), let h = try? FileHandle(forWritingTo: part) {
            writer = h; writerPart = part; writerFinal = final; encryptor = enc; writerBytes = 0; writerExpected = 0
        }
        return .network(URLRequest(url: url))
    }

    /// A titkosított fájl visszafejtése és betáplálása a demuxerbe (háttérszálon, blokkonként; a q sorban csak a hozzáfűzés történik).
    private func startFileFeed(_ dec: BlockDecryptor, first: Data) {
        feedToken += 1
        let tok = feedToken
        q.async {
            guard tok == self.feedToken else { return }
            self.demux.append(first)
            self.pump()
        }
        feedQ.async {
            defer { dec.close() }
            do {
                while self.q.sync(execute: { tok == self.feedToken }) {
                    guard let plain = try dec.read(blocks: 16) else { break }
                    self.q.async {
                        guard tok == self.feedToken else { return }
                        self.demux.append(plain)
                        self.pump()
                    }
                }
                self.q.async {
                    guard tok == self.feedToken else { return }
                    self.finished = true
                    self.pump()
                }
            } catch {
                self.q.async {
                    guard tok == self.feedToken else { return }
                    self.fail("a mentett hang sérült")
                }
            }
        }
    }

    // MARK: - nyilvános vezérlők

    public func load(url: URL, startAt: Double, autoplay: Bool, duration: Double, meta: [String: Any]) {
        q.async {
            self.gen += 1
            self.task?.cancel()
            self.node.stop()
            self.feedToken += 1
            self.node.volume = self.gain
            self.demux = OggOpusDemuxer()
            self.decoder = nil
            self.finished = false
            self.cursor = 0
            self.pendingSkip = 0
            self.baseSeconds = 0
            self.frozenPos = max(0, startAt)
            self.scheduled = 0
            self.wantPlay = autoplay
            self.playing = false
            self.buffering = true
            self.ended = false
            self.durationSec = duration
            self.meta = meta
            self.artwork = nil
            self.seekTarget = startAt > 0.5 ? Int(startAt * opusSampleRate) : nil
            self.setupRemoteCommands()
            self.activateSession()
            switch self.makeSource(for: url) {
            case .network(let req):
                let t = self.urlSession.dataTask(with: req)
                self.task = t
                t.resume()
            case .file(let dec, let first):
                self.task = nil
                self.startFileFeed(dec, first: first)
            }
            self.startTimer()
            self.loadArtwork(gen: self.gen)
            self.updateNowPlaying()
            self.emitStatus()
        }
    }

    public func setGain(_ g: Float) {
        q.async {
            self.gain = max(0, min(1, g))
            self.node.volume = self.gain
        }
    }

    public func play() {
        q.async {
            self.wantPlay = true
            self.startPlaybackIfReady()
            self.updateNowPlaying()
            self.emitStatus()
        }
    }

    public func pause() {
        q.async {
            self.wantPlay = false
            if self.playing {
                self.frozenPos = self.currentPosition()
                self.node.pause()
                self.playing = false
            }
            self.updateNowPlaying()
            self.emitStatus()
        }
    }

    public func seek(_ seconds: Double) {
        q.async {
            let target = Int(max(0, seconds) * opusSampleRate)
            self.gen += 1
            self.node.stop()
            self.scheduled = 0
            self.playing = false
            self.ended = false
            self.frozenPos = max(0, seconds)
            self.seekTarget = target
            self.buffering = true
            self.pump()
            self.updateNowPlaying()
            self.emitStatus()
        }
    }

    public func stop() {
        q.async {
            self.gen += 1
            self.feedToken += 1
            self.closeWriter(commit: false)
            self.task?.cancel()
            self.task = nil
            self.node.stop()
            self.scheduled = 0
            self.playing = false
            self.wantPlay = false
            self.stopTimer()
            DispatchQueue.main.async { MPNowPlayingInfoCenter.default().nowPlayingInfo = nil }
        }
    }

    // MARK: - hálózat

    public func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            completionHandler(.cancel)
            q.async {
                if dataTask.taskIdentifier == self.task?.taskIdentifier { self.fail("HTTP \(http.statusCode)") }
            }
            return
        }
        if let http = response as? HTTPURLResponse, http.statusCode == 200 {
            q.async { if dataTask.taskIdentifier == self.task?.taskIdentifier { self.writerExpected = http.expectedContentLength } }
        } else {
            // részleges (206) vagy ismeretlen válasz: nem teljes fájl, ezért nem mentjük
            q.async { if dataTask.taskIdentifier == self.task?.taskIdentifier { self.closeWriter(commit: false) } }
        }
        completionHandler(.allow)
    }

    public func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        q.async {
            guard dataTask.taskIdentifier == self.task?.taskIdentifier else { return }
            if let h = self.writer, let enc = self.encryptor {
                do { try h.write(contentsOf: try enc.update(data)); self.writerBytes += Int64(data.count) } catch { self.closeWriter(commit: false) }   // tele a tárhely: a lejátszás megy tovább, csak nem mentjük
            }
            self.demux.append(data)
            self.pump()
        }
    }

    public func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        q.async {
            guard task.taskIdentifier == self.task?.taskIdentifier else { return }
            if error == nil, self.writer != nil, self.writerBytes > 0, self.writerExpected <= 0 || self.writerBytes == self.writerExpected { self.closeWriter(commit: true) } else { self.closeWriter(commit: false) }
            if let e = error as NSError? {
                if e.code == NSURLErrorCancelled { return }
                self.fail("letöltés: \(e.localizedDescription)")
                return
            }
            self.finished = true
            self.pump()
        }
    }

    // MARK: - dekódolás és ütemezés

    private func pump() {
        if let f = demux.failed { fail(f); return }
        guard let head = demux.head else { return }
        if decoder == nil {
            guard let d = OpusPCMDecoder(channels: head.channels) else { fail("az Opus dekóder nem érhető el"); return }
            decoder = d
            pendingSkip = head.preSkip
            do { try configureEngine(channels: head.channels, format: d.pcmFormat) } catch { fail("hangmotor: \(error.localizedDescription)"); return }
        }
        guard let dec = decoder else { return }

        if let target = seekTarget {
            // a célponthoz (és még ~1 mp előre) kell elég letöltött adat
            if demux.totalSamples < target + Int(opusSampleRate) && !finished { setBuffering(true); return }
            let logical = min(target, max(0, demux.totalSamples - head.preSkip - 1))
            let raw = logical + head.preSkip
            let idx = demux.packetIndex(forSample: raw)
            cursor = max(0, idx - 4)                      // előgörgetés: az Opus dekóder állapota ~80 ms alatt beáll
            pendingSkip = raw - (demux.starts.isEmpty ? 0 : demux.starts[cursor])
            dec.reset()
            baseSeconds = Double(logical) / opusSampleRate
            frozenPos = baseSeconds
            seekTarget = nil
        }

        while scheduled < maxAhead {
            let have = demux.packets.count - cursor
            if have <= 0 { break }
            if have < chunkPackets && !finished { break }
            let n = min(chunkPackets, have)
            let list = Array(demux.packets[cursor..<(cursor + n)])
            cursor += n
            do {
                let pcm = try dec.decode(list)
                schedule(pcm)
            } catch {
                fail("dekódolás: \(error.localizedDescription)")
                return
            }
        }

        let drained = cursor >= demux.packets.count && finished
        if scheduled == 0 {
            if drained { finishTrack() } else { setBuffering(true) }
        } else {
            setBuffering(false)
            startPlaybackIfReady()
        }
    }

    private func schedule(_ pcm: AVAudioPCMBuffer) {
        var buffer = pcm
        if pendingSkip > 0 {
            let total = Int(pcm.frameLength)
            let drop = min(pendingSkip, total)
            pendingSkip -= drop
            if drop >= total { return }
            let rem = total - drop
            guard let nb = AVAudioPCMBuffer(pcmFormat: pcm.format, frameCapacity: AVAudioFrameCount(rem)),
                  let src = pcm.floatChannelData, let dst = nb.floatChannelData else { return }
            for ch in 0..<Int(pcm.format.channelCount) {
                memcpy(dst[ch], src[ch] + drop, rem * MemoryLayout<Float>.size)
            }
            nb.frameLength = AVAudioFrameCount(rem)
            buffer = nb
        }
        scheduled += 1
        let g = gen
        node.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            guard let self = self else { return }
            self.q.async {
                guard self.gen == g else { return }
                self.scheduled -= 1
                self.pump()
            }
        }
    }

    private func startPlaybackIfReady() {
        guard wantPlay, !playing, scheduled > 0, decoder != nil, !ended else { return }
        do {
            if !engine.isRunning { try engine.start() }
            node.play()
            playing = true
            emitStatus()
            updateNowPlaying()
        } catch {
            fail("lejátszás: \(error.localizedDescription)")
        }
    }

    private func finishTrack() {
        if ended { return }
        ended = true
        playing = false
        wantPlay = false
        frozenPos = durationSec > 0 ? durationSec : currentPosition()
        emitStatus()
        emit("ended", [:])
    }

    private func setBuffering(_ v: Bool) {
        if buffering != v { buffering = v; emitStatus() }
    }

    private func fail(_ message: String) {
        gen += 1
        feedToken += 1
        closeWriter(commit: false)
        task?.cancel()
        node.stop()
        scheduled = 0
        playing = false
        wantPlay = false
        emit("error", ["message": message])
    }

    // MARK: - hangmotor és munkamenet

    private func configureEngine(channels: Int, format: AVAudioFormat) throws {
        if !attached {
            engine.attach(node)
            attached = true
        }
        if engineChannels != channels {
            node.stop()
            engine.stop()
            engine.disconnectNodeOutput(node)
            engine.connect(node, to: engine.mainMixerNode, format: format)
            engineChannels = channels
        }
        if !engine.isRunning { try engine.start() }
    }

    private func activateSession() {
        let s = AVAudioSession.sharedInstance()
        do {
            try s.setCategory(.playback, mode: .default, options: [])
            try s.setActive(true)
        } catch { /* a lejátszás induláskor újra próbálja */ }
    }

    private func observeSession() {
        let nc = NotificationCenter.default
        nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { [weak self] note in
            guard let self = self, let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
            var resume = false
            if type == .ended, let o = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt {
                resume = AVAudioSession.InterruptionOptions(rawValue: o).contains(.shouldResume)
            }
            self.q.async {
                if type == .began {
                    if self.playing { self.frozenPos = self.currentPosition(); self.node.pause(); self.playing = false }
                    self.emitStatus()
                } else if resume {
                    self.activateSession()
                    self.wantPlay = true
                    self.startPlaybackIfReady()
                }
            }
        }
        nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: nil) { [weak self] note in
            guard let self = self, let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                  AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable else { return }
            self.q.async {      // pl. kihúzták a fejhallgatót: szünet
                self.wantPlay = false
                if self.playing { self.frozenPos = self.currentPosition(); self.node.pause(); self.playing = false }
                self.emitStatus()
            }
        }
        nc.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { [weak self] _ in
            self?.q.async {      // a hangeszköz változott: a motort újra kell indítani
                guard let self = self else { return }
                let was = self.playing
                if !self.engine.isRunning { try? self.engine.start() }
                if was { self.node.play() }
            }
        }
    }

    // MARK: - pozíció, állapot

    private func currentPosition() -> Double {
        if !playing { return frozenPos }
        if let nt = node.lastRenderTime, let pt = node.playerTime(forNodeTime: nt), pt.sampleTime >= 0 {
            return baseSeconds + Double(pt.sampleTime) / pt.sampleRate
        }
        return baseSeconds
    }

    private func emitStatus() {
        var dur = durationSec
        if finished && !demux.packets.isEmpty, let h = demux.head {
            dur = Double(max(0, demux.totalSamples - h.preSkip)) / opusSampleRate
        }
        emit("status", ["playing": playing, "buffering": buffering, "position": currentPosition(), "duration": dur])
    }

    private func startTimer() {
        stopTimer()
        let t = DispatchSource.makeTimerSource(queue: q)
        t.schedule(deadline: .now() + 0.25, repeating: 0.25)
        t.setEventHandler { [weak self] in self?.emitStatus() }
        t.resume()
        timer = t
    }

    private func stopTimer() {
        timer?.cancel()
        timer = nil
    }

    // MARK: - zárolt képernyő

    private func updateNowPlaying() {
        var info: [String: Any] = [:]
        if let v = meta["title"] as? String { info[MPMediaItemPropertyTitle] = v }
        if let v = meta["artist"] as? String { info[MPMediaItemPropertyArtist] = v }
        if let v = meta["album"] as? String { info[MPMediaItemPropertyAlbumTitle] = v }
        if durationSec > 0 { info[MPMediaItemPropertyPlaybackDuration] = durationSec }
        info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = currentPosition()
        info[MPNowPlayingInfoPropertyPlaybackRate] = playing ? 1.0 : 0.0
        if let a = artwork { info[MPMediaItemPropertyArtwork] = a }
        DispatchQueue.main.async { MPNowPlayingInfoCenter.default().nowPlayingInfo = info }
    }

    private func loadArtwork(gen g: Int) {
        guard let s = meta["artwork"] as? String, let url = URL(string: s) else { return }
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let self = self, let data = data, let img = UIImage(data: data) else { return }
            self.q.async {
                guard self.gen >= g else { return }
                self.artwork = MPMediaItemArtwork(boundsSize: img.size) { _ in img }
                self.updateNowPlaying()
            }
        }.resume()
    }

    private func setupRemoteCommands() {
        if remoteReady { return }
        remoteReady = true
        DispatchQueue.main.async {
            let rc = MPRemoteCommandCenter.shared()
            rc.playCommand.isEnabled = true
            rc.pauseCommand.isEnabled = true
            rc.togglePlayPauseCommand.isEnabled = true
            rc.nextTrackCommand.isEnabled = true
            rc.previousTrackCommand.isEnabled = true
            rc.changePlaybackPositionCommand.isEnabled = true
            rc.playCommand.addTarget { [weak self] _ in self?.play(); return .success }
            rc.pauseCommand.addTarget { [weak self] _ in self?.pause(); return .success }
            rc.togglePlayPauseCommand.addTarget { [weak self] _ in
                guard let self = self else { return .commandFailed }
                self.q.async { if self.playing { self.pause() } else { self.play() } }
                return .success
            }
            rc.nextTrackCommand.addTarget { [weak self] _ in self?.emit("remote", ["cmd": "next"]); return .success }
            rc.previousTrackCommand.addTarget { [weak self] _ in self?.emit("remote", ["cmd": "prev"]); return .success }
            rc.changePlaybackPositionCommand.addTarget { [weak self] event in
                if let e = event as? MPChangePlaybackPositionCommandEvent { self?.seek(e.positionTime) }
                return .success
            }
        }
    }
}
