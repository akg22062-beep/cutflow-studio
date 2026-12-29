export type BaseTtsVoice = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export interface VoicePreset {
  id: string;
  name: string;
  nativeName?: string;
  baseVoice: BaseTtsVoice;
  language: string;
  gender: "Female" | "Male";
  role: string;
  description: string;
  stylePrompt: string;
  sampleText?: string;
}

export const STANDARD_VOICES: VoicePreset[] = [
  {
    id: "Kore",
    name: "Kore",
    baseVoice: "Kore",
    language: "en-US",
    gender: "Female",
    role: "Narrator",
    description: "Clear, warm narrator",
    stylePrompt: "Clear, warm, natural video narrator",
  },
  {
    id: "Puck",
    name: "Puck",
    baseVoice: "Puck",
    language: "en-US",
    gender: "Male",
    role: "Host",
    description: "Energetic, youthful host",
    stylePrompt: "Energetic, friendly, youthful video host",
  },
  {
    id: "Charon",
    name: "Charon",
    baseVoice: "Charon",
    language: "en-US",
    gender: "Male",
    role: "Documentary",
    description: "Deep, documentary voice",
    stylePrompt: "Deep, calm, authoritative documentary narrator",
  },
  {
    id: "Fenrir",
    name: "Fenrir",
    baseVoice: "Fenrir",
    language: "en-US",
    gender: "Male",
    role: "Trailer",
    description: "Bold, trailer tone",
    stylePrompt: "Bold, dramatic, resonant cinema trailer voice",
  },
  {
    id: "Zephyr",
    name: "Zephyr",
    baseVoice: "Zephyr",
    language: "en-US",
    gender: "Female",
    role: "Storyteller",
    description: "Calm, gentle storyteller",
    stylePrompt: "Calm, soothing, gentle storyteller",
  },
];

export const TAMIL_VOICES: VoicePreset[] = [
  {
    id: "ta-kavya",
    name: "Kavya",
    nativeName: "காவ்யா",
    baseVoice: "Kore",
    language: "ta-IN",
    gender: "Female",
    role: "Warm Narrator",
    description: "Clear, natural Chennai Tamil narrator",
    stylePrompt:
      "Speak in natural, warm Tamil (ta-IN) as a clear, expressive female video narrator with smooth Chennai diction, steady pacing, and inviting warmth.",
    sampleText: "வணக்கம்! இன்று நாம் ஒரு அற்புதமான புதிய பயணத்தைத் தொடங்கப் போகிறோம்.",
  },
  {
    id: "ta-arjun",
    name: "Arjun",
    nativeName: "அர்ஜுன்",
    baseVoice: "Charon",
    language: "ta-IN",
    gender: "Male",
    role: "Documentary",
    description: "Deep, resonant cinematic baritone",
    stylePrompt:
      "Speak in authoritative, deep Tamil (ta-IN) like a cinematic documentary narrator with rich baritone resonance, calm gravitas, and deliberate pauses.",
    sampleText: "பல நூற்றாண்டுகளுக்கு முன்பு, இந்தக் கடற்கரை ஒரு மாபெரும் பேரரசின் மையமாக விளங்கியது.",
  },
  {
    id: "ta-nila",
    name: "Nila",
    nativeName: "நிலா",
    baseVoice: "Zephyr",
    language: "ta-IN",
    gender: "Female",
    role: "Storyteller",
    description: "Soft, melodic bedtime & poetry tone",
    stylePrompt:
      "Speak in soft, melodic Tamil (ta-IN) as a gentle female storyteller with soothing emotional warmth, smooth rhythm, and delicate pauses.",
    sampleText: "நிலவொளி படர்ந்த அந்த இரவில், சிறு காற்றும் ஒரு இனிய கதையைச் சொல்லிக் கொண்டிருந்தது.",
  },
  {
    id: "ta-vikram",
    name: "Vikram",
    nativeName: "விக்ரம்",
    baseVoice: "Fenrir",
    language: "ta-IN",
    gender: "Male",
    role: "Cinema Trailer",
    description: "Bold, booming movie trailer voice",
    stylePrompt:
      "Speak in bold, dramatic, booming Tamil (ta-IN) like a blockbuster Tamil cinema trailer voiceover, intense energy, commanding presence, and sharp dramatic pauses.",
    sampleText: "வரலாறு திரும்புகிறது... இந்த முறை, யார் வெல்வார்கள் என்பது இன்னும் தீர்மானிக்கப்படவில்லை!",
  },
  {
    id: "ta-priya",
    name: "Priya",
    nativeName: "பிரியா",
    baseVoice: "Puck",
    language: "ta-IN",
    gender: "Female",
    role: "YouTuber",
    description: "Bright, upbeat lifestyle & reels host",
    stylePrompt:
      "Speak in energetic, cheerful, fast-paced Tamil (ta-IN) like a lively young Tamil YouTube and Reels creator, smiling tone, friendly everyday conversational energy.",
    sampleText: "ஹாய் ஃப்ரெண்ட்ஸ்! இன்னைக்கு நாம ரொம்ப சுவாரசியமான ஐந்து டிப்ஸ் பார்க்கப் போறோம்!",
  },
  {
    id: "ta-surya",
    name: "Surya",
    nativeName: "சூர்யா",
    baseVoice: "Puck",
    language: "ta-IN",
    gender: "Male",
    role: "Tech Host",
    description: "Crisp, modern tech & tutorial voice",
    stylePrompt:
      "Speak in crisp, confident, modern Tamil (ta-IN) as an engaging male tech reviewer and tutorial host, clear articulation, upbeat yet informative cadence.",
    sampleText: "இந்தப் புதிய அம்சம் உங்கள் வீடியோ எடிட்டிங் வேலையை மிக எளிதாகவும் வேகமாகவும் மாற்றும்.",
  },
  {
    id: "ta-meera",
    name: "Meera",
    nativeName: "மீரா",
    baseVoice: "Kore",
    language: "ta-IN",
    gender: "Female",
    role: "News Anchor",
    description: "Polished, crisp broadcast anchor",
    stylePrompt:
      "Speak in crisp, neutral, authoritative standard Tamil (ta-IN) like a primetime Tamil television news anchor, precise pronunciation, balanced formal pacing.",
    sampleText: "வணக்கம், முக்கியச் செய்திகள். இன்று நாடு முழுவதும் பல புதிய தொழில்நுட்ப அறிவிப்புகள் வெளியாகியுள்ளன.",
  },
  {
    id: "ta-karthik",
    name: "Karthik",
    nativeName: "கார்த்திக்",
    baseVoice: "Fenrir",
    language: "ta-IN",
    gender: "Male",
    role: "Sports Energy",
    description: "Electrifying cricket & live hype voice",
    stylePrompt:
      "Speak in passionate, high-energy Tamil (ta-IN) like an electrifying Tamil cricket and sports commentator, rising excitement, lively punchy rhythm.",
    sampleText: "என்ன ஒரு அற்புதமான ஷாட்! பந்து நேராக எல்லையைத் தாண்டி சிக்ஸராகப் பறக்கிறது!",
  },
  {
    id: "ta-ananya",
    name: "Ananya",
    nativeName: "அனன்யா",
    baseVoice: "Zephyr",
    language: "ta-IN",
    gender: "Female",
    role: "Calm & Devotional",
    description: "Serene, slow mindfulness & spiritual guide",
    stylePrompt:
      "Speak in slow, tranquil, serene Tamil (ta-IN) as a calm female meditation and devotional guide, peaceful breathing, warm reassuring softness.",
    sampleText: "ஆழமாக மூச்சை உள்ளே இழுத்து, மனதில் அமைதியையும் நேர்மறை எண்ணங்களையும் நிறைத்துக் கொள்ளுங்கள்.",
  },
  {
    id: "ta-raghavan",
    name: "Raghavan",
    nativeName: "ராகவன்",
    baseVoice: "Charon",
    language: "ta-IN",
    gender: "Male",
    role: "Classic Literary",
    description: "Dignified Senthamizh heritage narrator",
    stylePrompt:
      "Speak in dignified, poetic Tamil (ta-IN) with classic Senthamizh grace like a distinguished elder Tamil scholar and literary narrator, measured cadence, timeless warmth.",
    sampleText: "தமிழ் மொழியின் இனிமையும் பண்பாட்டின் பெருமையும் காலங்களைக் கடந்து என்றும் நிலைத்திருக்கும்.",
  },
];

export const ALL_VOICE_PRESETS: VoicePreset[] = [...TAMIL_VOICES, ...STANDARD_VOICES];

export function findVoicePreset(voiceId: string): VoicePreset | undefined {
  return ALL_VOICE_PRESETS.find((v) => v.id === voiceId);
}
