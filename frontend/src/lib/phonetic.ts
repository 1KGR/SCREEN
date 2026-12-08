/**
 * Lightweight offline phonetic transliteration for Indian cinema screenwriters
 * (Tamil, Hindi, Telugu, Malayalam, Kannada). Converts common Romanized cinema words
 * and syllable patterns cleanly on space/word boundary without external APIs.
 */

export type ScriptLangMode = "en" | "ta" | "hi" | "te" | "ml" | "kn" | "bn" | "gu" | "pa" | "or";

export const SCRIPT_LANG_OPTIONS: Array<{ id: ScriptLangMode; label: string }> = [
  { id: "en", label: "English" },
  { id: "ta", label: "தமிழ் (Tamil Phonetic)" },
  { id: "hi", label: "हिन्दी (Hindi Phonetic)" },
  { id: "te", label: "తెలుగు (Telugu Phonetic)" },
  { id: "ml", label: "മലയാളം (Malayalam Phonetic)" },
  { id: "kn", label: "ಕನ್ನಡ (Kannada Phonetic)" },
  { id: "bn", label: "বাংলা (Bengali Phonetic)" },
  { id: "gu", label: "ગુજરાતી (Gujarati Phonetic)" },
  { id: "pa", label: "ਪੰਜਾਬੀ (Punjabi Phonetic)" },
  { id: "or", label: "ଓଡ଼ିଆ (Odia Phonetic)" },
];

const PHRASE_DICTS: Record<Exclude<ScriptLangMode, "en">, Record<string, string>> = {
  ta: {
    mazhai: "மழை",
    peyyuthu: "பெய்கிறது",
    iravu: "இரவு",
    kaalai: "காலை",
    vaanga: "வாங்க",
    ponga: "போங்க",
    vaa: "வா",
    po: "போ",
    seri: "சரி",
    enna: "என்ன",
    aachu: "ஆச்சு",
    inga: "இங்கே",
    anga: "அங்கே",
    sollu: "சொல்லு",
    illa: "இல்ல",
    aamam: "ஆமாம்",
    namba: "நம்ம",
    neram: "நேரம்",
    kathavu: "கதவு",
    padagu: "படகு",
    kaithi: "கைதி",
    thambi: "தம்பி",
    anna: "அண்ணா",
    amma: "அம்மா",
    appa: "அப்பா",
    nanba: "நண்பா",
    vanakkam: "வணக்கம்",
    poittu: "போயிட்டு",
    varen: "வரேன்",
  },
  hi: {
    barish: "बारिश",
    raat: "रात",
    subah: "सुबह",
    chalo: "चलो",
    ruko: "रुको",
    kya: "क्या",
    hua: "हुआ",
    theek: "ठीक",
    hai: "है",
    nahi: "नहीं",
    haan: "हाँ",
    yahan: "यहाँ",
    wahan: "वहाँ",
    darwaza: "दरवाज़ा",
    samay: "समय",
    dost: "दोस्त",
    bhai: "भाई",
    namaste: "नमस्ते",
  },
  te: {
    varsham: "వర్షం",
    ratri: "రాత్రి",
    randi: "రండి",
    vellandi: "వెళ్ళండి",
    emi: "ఏమి",
    ayindi: "అయింది",
    sare: "సరే",
    ikkada: "ఇక్కడ",
    akkada: "అక్కడ",
    kadhu: "కాదు",
    avunu: "అవును",
    talupu: "తలుపు",
  },
  ml: {
    mazha: "മഴ",
    rathri: "രാത്രി",
    varu: "വരൂ",
    poku: "പോകൂ",
    entha: "എന്താ",
    sheri: "ശരി",
    ivide: "ഇവിടെ",
    avide: "അവിടെ",
    alla: "അല്ല",
    athe: "അതെ",
    vathil: "വാതിൽ",
  },
  kn: {
    male: "ಮಳೆ",
    ratri: "ರಾತ್ರಿ",
    banni: "ಬನ್ನಿ",
    hogi: "ಹೋಗಿ",
    enu: "ಏನು",
    sari: "ಸರಿ",
    illi: "ಇಲ್ಲಿ",
    alli: "ಅಲ್ಲಿ",
    illa: "ಇಲ್ಲ",
    houdu: "ಹೌದು",
    bagilu: "ಬಾಗಿಲು",
  },
  bn: {
    brishti: "বৃষ্টি",
    raat: "রাত",
    ashun: "আসুন",
    jaan: "যান",
    ki: "কি",
    thik: "ঠিক",
    ekhane: "এখানে",
    okhane: "ওখানে",
    na: "না",
    haan: "হ্যাঁ",
  },
  gu: {
    varsad: "વરસાદ",
    raat: "રાત",
    aavo: "આવો",
    jao: "જાઓ",
    shu: "શું",
    barabar: "બરાબર",
    na: "ના",
    haa: "હા",
  },
  pa: {
    meenh: "ਮੀਂਹ",
    raat: "ਰਾਤ",
    aao: "ਆਓ",
    jao: "ਜਾਓ",
    ki: "ਕੀ",
    theek: "ਠੀਕ",
    nahi: "ਨਹੀਂ",
    haan: "ਹਾਂ",
  },
  or: {
    barsa: "ବର୍ଷା",
    rati: "ରାତି",
    asantu: "ଆସନ୍ତୁ",
    jaantu: "ଯାଆନ୍ତୁ",
    kana: "କଣ",
    thika: "ଠିକ୍",
  },
};

export function transliterateLastWord(text: string, lang: ScriptLangMode): string {
  if (lang === "en") return text;
  const dict = PHRASE_DICTS[lang];
  // Match trailing word before the space just typed: e.g. "... mazhai "
  const match = text.match(/^([\s\S]*?)([A-Za-z]+)([\s.,!?]+)$/);
  if (!match) return text;
  const [, prefix, rawWord, trailing] = match;
  // Never transliterate Fountain scene headings or ALL-CAPS character cues
  const lineStart = prefix.split("\n").pop() ?? "";
  if (/^\s*(?:[0-9]+[A-Za-z]?\s+)?(?:INT\.|EXT\.|I\/E\.)/i.test(lineStart)) return text;
  if (rawWord === rawWord.toUpperCase() && rawWord.length >= 2) return text;

  const replacement = dict[rawWord.toLowerCase()];
  if (!replacement) return text;
  return `${prefix}${replacement}${trailing}`;
}
