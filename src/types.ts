export interface ArtistRef { id: number; name: string; image_url?: string | null }
export interface Track {
  id: number;
  title: string;
  artists: ArtistRef[];
  album: { id: number; title: string; year?: number | null } | null;
  track_no?: number | null;
  duration_ms: number;
  explicit?: boolean;
  lyrics?: 'word' | 'line' | 'plain' | null;
  loudness?: number | null; // integrált hangosság (LUFS), EBU R128
  peak?: number | null;     // true peak (dBFS)
  audio_url: string;
  cover_url: string | null;
}
export interface CatAlbum { id: number; title: string; year: number | null; artist: { id: number; name: string }; tracks: number; cover_url: string | null }
export interface CatArtistForYou extends CatArtist { reason?: 'listened' | 'suggested' }
export interface CatArtist { id: number; name: string; image_url: string | null; track_count: number; album_count: number }
export interface CatPlaylist { id: number; name: string; tracks: number }
export interface UserPlaylist { id: number; name: string; tracks?: number; track_count?: number; description?: string | null; shared?: boolean; share_code?: string | null; collab?: boolean; members?: number; imported?: boolean }
export interface PlaylistOwner { id: number; username: string; display_name: string | null }
export interface SharedPlaylist { id: number; name: string; tracks: number; share_code: string | null; collab: boolean; role: 'member' | 'follower'; can_edit: boolean; owner: PlaylistOwner }
export interface Me { id: number; email: string; username: string; display_name?: string; bio?: string; plan?: string; plus_until?: string | null; avatar_url?: string | null }
// kind: milyen algoritmus hozta létre (artist | heavy | discover | fresh | rediscover | decade | popular | random); seed: pl. az előadó neve / az évtized
export interface Mix { n: number; tracks: Track[]; artists: string[]; cover: string | null; kind?: string; seed?: string | null }
