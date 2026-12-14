import ExpoModulesCore

// JS <-> OpusPlayer híd. Események: status {playing, buffering, position, duration}, ended, error {message}, remote {cmd}
public class LunoOpusModule: Module {
  private var player: OpusPlayer?

  private func ensurePlayer() -> OpusPlayer {
    if let p = player { return p }
    let p = OpusPlayer { [weak self] name, body in
      let converted: [String: Any?] = body.mapValues { $0 as Any? }
      self?.sendEvent(name, converted)
    }
    player = p
    return p
  }

  public func definition() -> ModuleDefinition {
    Name("LunoOpus")

    Events("status", "ended", "error", "remote")

    // a félbemaradt (.part) gyorsítótár-fájlok törlése induláskor
    OnCreate {
      _ = AudioCrypt.masterKey()
      if AudioCrypt.freshKey { AudioCache.clear() } else { AudioCache.cleanParts() }   // új / elveszett kulcs: a régi titkosított fájlok használhatatlanok
    }

    // Tud-e az eszköz Opust dekódolni (Apple AudioToolbox)? Ha nem, a JS az AAC motorra vált.
    Function("isSupported") { () -> Bool in
      return OpusPlayer.isSupported()
    }

    Function("load") { (url: String, startAt: Double, autoplay: Bool, duration: Double, meta: [String: Any]) in
      guard let u = URL(string: url) else {
        self.sendEvent("error", ["message": "érvénytelen URL"])
        return
      }
      self.ensurePlayer().load(url: u, startAt: startAt, autoplay: autoplay, duration: duration, meta: meta)
    }

    Function("play") { () in self.ensurePlayer().play() }
    Function("pause") { () in self.ensurePlayer().pause() }
    Function("seek") { (seconds: Double) in self.ensurePlayer().seek(seconds) }
    Function("setGain") { (gain: Double) in self.ensurePlayer().setGain(Float(gain)) }
    Function("stop") { () in self.player?.stop() }

    // Gyorsítótár: be/ki + méretkorlát (MB, 0 = korlátlan); a mappa az app saját tárolójában van
    Function("setCache") { (enabled: Bool, limitMB: Double) in
      self.ensurePlayer().setCache(enabled: enabled, limitBytes: Int64(max(0, limitMB) * 1_048_576))
    }
    Function("cacheStats") { () -> [String: Any] in
      let s = AudioCache.stats()
      return ["bytes": s.bytes, "ids": s.ids]
    }
    Function("clearCache") { () in AudioCache.clear() }
  }
}
