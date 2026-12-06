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
  audio_url: string;
  cover_url: string | null;
}
export interface CatAlbum { id: number; title: string; year: number | null; artist: { id: number; name: string }; tracks: number; cover_url: string | null }
export interface CatArtist { id: number; name: string; image_url: string | null; track_count: number; album_count: number }
export interface CatPlaylist { id: number; name: string; tracks: number }
export interface UserPlaylist { id: number; name: string; tracks?: number; track_count?: number; description?: string | null }
export interface Me { id: number; email: string; username: string; display_name?: string; plan?: string; avatar_url?: string | null }
export interface Mix { n: number; tracks: Track[]; artists: string[]; cover: string | null }
