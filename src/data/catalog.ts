export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const WORLD_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', name: 'Korean', nativeName: '한국어' },
  { code: 'zh', name: 'Chinese (Mandarin)', nativeName: '中文' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski' },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska' },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk' },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi' },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית' },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
];

export const INTEREST_OPTIONS: string[] = [
  'Design',
  'Software Engineering',
  'Music Production',
  'Photography',
  'Language Exchange',
  'World Cinema',
  'Travel & Culture',
  'Culinary Arts',
  'Architecture',
  'Science & Space',
  'Literature',
  'Startups',
  'Gaming',
  'Climate & Nature',
  'Fitness & Running',
];

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
}

export const NOTE_MUSIC_TRACKS: MusicTrack[] = [
  { id: 'trk_1', title: 'Midnight in Shibuya', artist: 'Kaito Mori', genre: 'Lo-Fi Electronic' },
  { id: 'trk_2', title: 'Rio Horizon', artist: 'Clara Luz', genre: 'Bossa Nova' },
  { id: 'trk_3', title: 'Nordic Rain', artist: 'Soren Lind', genre: 'Ambient Piano' },
  { id: 'trk_4', title: 'Sahara Dusk', artist: 'Amara Diallo', genre: 'Afro-Soul' },
  { id: 'trk_5', title: 'Seine Reverie', artist: 'Lucie Laurent', genre: 'Indie Acoustic' },
  { id: 'trk_6', title: 'Seoul Neon', artist: 'Minjun Park', genre: 'Synthwave' },
  { id: 'trk_7', title: 'Lisbon Tram 28', artist: 'Tiago Neves', genre: 'Fado Fusion' },
  { id: 'trk_8', title: 'Monsoon Echo', artist: 'Aarav Rao', genre: 'Instrumental' },
];

export interface StickerItem {
  id: string;
  label: string;
  glyph: string;
  caption: string;
}

export const AURIX_STICKERS: StickerItem[] = [
  { id: 'stk_wave', label: 'Global Wave', glyph: '👋', caption: 'Hello from across the globe!' },
  { id: 'stk_globe', label: 'World Connected', glyph: '🌍', caption: 'Worldwide vibes' },
  { id: 'stk_coffee', label: 'Coffee Break', glyph: '☕', caption: 'Grabbing a coffee' },
  { id: 'stk_rocket', label: 'Launch', glyph: '🚀', caption: 'Let’s build!' },
  { id: 'stk_music', label: 'In Tune', glyph: '🎧', caption: 'Listening right now' },
  { id: 'stk_camera', label: 'Captured', glyph: '📸', caption: 'Snapshot moment' },
  { id: 'stk_clap', label: 'Bravo', glyph: '👏', caption: 'Well said!' },
  { id: 'stk_fire', label: 'Brilliant', glyph: '🔥', caption: 'That’s awesome' },
  { id: 'stk_heart', label: 'Appreciate', glyph: '💙', caption: 'Sending good energy' },
  { id: 'stk_plane', label: 'Traveling', glyph: '✈️', caption: 'On the move' },
  { id: 'stk_translate', label: 'Polyglot', glyph: '🗣️', caption: 'Language exchange!' },
  { id: 'stk_party', label: 'Celebrate', glyph: '🎉', caption: 'Cheers!' },
];

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🌍'];

export type ReactionCategoryId = 'all' | 'faces' | 'hands' | 'hearts' | 'world' | 'vibes';

export interface ReactionEmojiItem {
  emoji: string;
  label: string;
  keywords: string[];
  category: Exclude<ReactionCategoryId, 'all'>;
}

export const REACTION_CATEGORIES: Array<{ id: ReactionCategoryId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'faces', label: 'Faces' },
  { id: 'hands', label: 'Hands' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'world', label: 'World' },
  { id: 'vibes', label: 'Vibes' },
];

export const REACTION_EMOJI_CATALOG: ReactionEmojiItem[] = [
  // Faces
  { emoji: '😂', label: 'Joy', keywords: ['laugh', 'funny', 'lol', 'tears'], category: 'faces' },
  { emoji: '😊', label: 'Smile', keywords: ['happy', 'warm', 'smile', 'blush'], category: 'faces' },
  { emoji: '😍', label: 'Heart Eyes', keywords: ['love', 'adore', 'crush'], category: 'faces' },
  { emoji: '🤩', label: 'Star Struck', keywords: ['wow', 'amazed', 'excited'], category: 'faces' },
  { emoji: '🥳', label: 'Party Face', keywords: ['celebrate', 'birthday', 'party'], category: 'faces' },
  { emoji: '😎', label: 'Cool', keywords: ['sunglasses', 'chill', 'awesome'], category: 'faces' },
  { emoji: '😮', label: 'Surprised', keywords: ['wow', 'shocked', 'omg'], category: 'faces' },
  { emoji: '🤔', label: 'Thinking', keywords: ['hmm', 'wonder', 'idea'], category: 'faces' },
  { emoji: '🥹', label: 'Touched', keywords: ['aww', 'emotional', 'proud'], category: 'faces' },
  { emoji: '😢', label: 'Sad', keywords: ['cry', 'tear', 'sorry'], category: 'faces' },
  { emoji: '🤯', label: 'Mind Blown', keywords: ['shock', 'crazy', 'wild'], category: 'faces' },
  { emoji: '🫡', label: 'Salute', keywords: ['respect', 'yes', 'roger'], category: 'faces' },
  // Hands
  { emoji: '👍', label: 'Thumbs Up', keywords: ['like', 'yes', 'agree', 'good', 'ok'], category: 'hands' },
  { emoji: '👎', label: 'Thumbs Down', keywords: ['dislike', 'no'], category: 'hands' },
  { emoji: '👏', label: 'Clap', keywords: ['applause', 'bravo', 'congrats'], category: 'hands' },
  { emoji: '🙌', label: 'Raising Hands', keywords: ['hooray', 'praise', 'celebrate'], category: 'hands' },
  { emoji: '🙏', label: 'Thank You', keywords: ['please', 'thanks', 'grateful', 'pray'], category: 'hands' },
  { emoji: '🤝', label: 'Handshake', keywords: ['deal', 'agree', 'partner'], category: 'hands' },
  { emoji: '👋', label: 'Wave', keywords: ['hello', 'hi', 'bye'], category: 'hands' },
  { emoji: '🫶', label: 'Heart Hands', keywords: ['love', 'support', 'care'], category: 'hands' },
  { emoji: '💪', label: 'Strong', keywords: ['power', 'flex', 'go'], category: 'hands' },
  { emoji: '✌️', label: 'Peace', keywords: ['victory', 'chill', 'two'], category: 'hands' },
  // Hearts
  { emoji: '❤️', label: 'Red Heart', keywords: ['love', 'heart', 'like'], category: 'hearts' },
  { emoji: '❤️‍🔥', label: 'Heart on Fire', keywords: ['passion', 'fire', 'love'], category: 'hearts' },
  { emoji: '🧡', label: 'Orange Heart', keywords: ['warm', 'heart'], category: 'hearts' },
  { emoji: '💛', label: 'Yellow Heart', keywords: ['friendship', 'gold', 'heart'], category: 'hearts' },
  { emoji: '💚', label: 'Green Heart', keywords: ['nature', 'heart'], category: 'hearts' },
  { emoji: '💜', label: 'Purple Heart', keywords: ['heart', 'purple'], category: 'hearts' },
  { emoji: '🤍', label: 'White Heart', keywords: ['pure', 'heart'], category: 'hearts' },
  { emoji: '💯', label: '100', keywords: ['perfect', 'facts', 'agree', 'hundred'], category: 'hearts' },
  // World
  { emoji: '🌍', label: 'Globe Europe-Africa', keywords: ['world', 'earth', 'global', 'planet'], category: 'world' },
  { emoji: '🌎', label: 'Globe Americas', keywords: ['world', 'earth', 'global'], category: 'world' },
  { emoji: '🌏', label: 'Globe Asia-Australia', keywords: ['world', 'earth', 'global'], category: 'world' },
  { emoji: '✈️', label: 'Airplane', keywords: ['travel', 'flight', 'trip'], category: 'world' },
  { emoji: '🗺️', label: 'World Map', keywords: ['map', 'explore', 'travel'], category: 'world' },
  { emoji: '🗣️', label: 'Speaking', keywords: ['translate', 'language', 'voice'], category: 'world' },
  { emoji: '🌅', label: 'Sunrise', keywords: ['morning', 'horizon', 'view'], category: 'world' },
  { emoji: '🌙', label: 'Crescent Moon', keywords: ['night', 'sleep', 'evening'], category: 'world' },
  // Vibes
  { emoji: '🔥', label: 'Fire', keywords: ['hot', 'lit', 'awesome', 'flame'], category: 'vibes' },
  { emoji: '🎉', label: 'Party Popper', keywords: ['celebrate', 'congrats', 'win'], category: 'vibes' },
  { emoji: '✨', label: 'Sparkles', keywords: ['magic', 'shine', 'new', 'clean'], category: 'vibes' },
  { emoji: '🚀', label: 'Rocket', keywords: ['launch', 'fast', 'ship', 'moon'], category: 'vibes' },
  { emoji: '⚡', label: 'Lightning', keywords: ['fast', 'energy', 'bolt'], category: 'vibes' },
  { emoji: '💡', label: 'Lightbulb', keywords: ['idea', 'smart', 'tip'], category: 'vibes' },
  { emoji: '☕', label: 'Coffee', keywords: ['morning', 'tea', 'break'], category: 'vibes' },
  { emoji: '🎧', label: 'Headphones', keywords: ['music', 'audio', 'listen'], category: 'vibes' },
  { emoji: '📸', label: 'Camera', keywords: ['photo', 'snap', 'pic'], category: 'vibes' },
  { emoji: '✅', label: 'Check Mark', keywords: ['done', 'yes', 'verified'], category: 'vibes' },
];

