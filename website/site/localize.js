/* Shows names, numbers and dates in the chosen language's script.
   State names are written by hand. District and mandi names are converted from
   their English spelling by rule, so some are only approximate. */

// First code point of each script. Indic Unicode blocks share one layout.
const SCRIPT = { hi: 0x900, mr: 0x900, bn: 0x980, as: 0x980, pa: 0xA00, gu: 0xA80, or: 0xB00, ta: 0xB80, te: 0xC00, kn: 0xC80, ml: 0xD00 };

const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Meghalaya', 'Nagaland', 'Odisha',
  'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

// Same order as STATES, separated by |
const STATE_NAMES = {
  hi: 'अंडमान और निकोबार द्वीपसमूह|आंध्र प्रदेश|असम|बिहार|चंडीगढ़|छत्तीसगढ़|दिल्ली|गुजरात|हरियाणा|हिमाचल प्रदेश|जम्मू और कश्मीर|झारखंड|कर्नाटक|केरल|मध्य प्रदेश|महाराष्ट्र|मेघालय|नागालैंड|ओडिशा|पंजाब|राजस्थान|तमिलनाडु|तेलंगाना|त्रिपुरा|उत्तर प्रदेश|उत्तराखंड|पश्चिम बंगाल',
  mr: 'अंदमान आणि निकोबार बेटे|आंध्र प्रदेश|आसाम|बिहार|चंदीगड|छत्तीसगड|दिल्ली|गुजरात|हरियाणा|हिमाचल प्रदेश|जम्मू आणि काश्मीर|झारखंड|कर्नाटक|केरळ|मध्य प्रदेश|महाराष्ट्र|मेघालय|नागालँड|ओडिशा|पंजाब|राजस्थान|तामिळनाडू|तेलंगणा|त्रिपुरा|उत्तर प्रदेश|उत्तराखंड|पश्चिम बंगाल',
  gu: 'આંદામાન અને નિકોબાર ટાપુઓ|આંધ્ર પ્રદેશ|આસામ|બિહાર|ચંડીગઢ|છત્તીસગઢ|દિલ્હી|ગુજરાત|હરિયાણા|હિમાચલ પ્રદેશ|જમ્મુ અને કાશ્મીર|ઝારખંડ|કર્ણાટક|કેરળ|મધ્ય પ્રદેશ|મહારાષ્ટ્ર|મેઘાલય|નાગાલેન્ડ|ઓડિશા|પંજાબ|રાજસ્થાન|તમિલનાડુ|તેલંગાણા|ત્રિપુરા|ઉત્તર પ્રદેશ|ઉત્તરાખંડ|પશ્ચિમ બંગાળ',
  bn: 'আন্দামান ও নিকোবর দ্বীপপুঞ্জ|অন্ধ্রপ্রদেশ|আসাম|বিহার|চণ্ডীগড়|ছত্তিশগড়|দিল্লি|গুজরাট|হরিয়ানা|হিমাচল প্রদেশ|জম্মু ও কাশ্মীর|ঝাড়খণ্ড|কর্ণাটক|কেরল|মধ্যপ্রদেশ|মহারাষ্ট্র|মেঘালয়|নাগাল্যান্ড|ওড়িশা|পাঞ্জাব|রাজস্থান|তামিলনাড়ু|তেলেঙ্গানা|ত্রিপুরা|উত্তরপ্রদেশ|উত্তরাখণ্ড|পশ্চিমবঙ্গ',
  as: 'আন্দামান আৰু নিকোবৰ দ্বীপপুঞ্জ|অন্ধ্ৰ প্ৰদেশ|অসম|বিহাৰ|চণ্ডীগড়|ছত্তীশগড়|দিল্লী|গুজৰাট|হাৰিয়ানা|হিমাচল প্ৰদেশ|জম্মু আৰু কাশ্মীৰ|ঝাৰখণ্ড|কৰ্ণাটক|কেৰালা|মধ্য প্ৰদেশ|মহাৰাষ্ট্ৰ|মেঘালয়|নাগালেণ্ড|ওড়িশা|পাঞ্জাব|ৰাজস্থান|তামিলনাডু|তেলেংগানা|ত্ৰিপুৰা|উত্তৰ প্ৰদেশ|উত্তৰাখণ্ড|পশ্চিম বংগ',
  or: 'ଆଣ୍ଡାମାନ ଓ ନିକୋବର ଦ୍ୱୀପପୁଞ୍ଜ|ଆନ୍ଧ୍ର ପ୍ରଦେଶ|ଆସାମ|ବିହାର|ଚଣ୍ଡୀଗଡ଼|ଛତିଶଗଡ଼|ଦିଲ୍ଲୀ|ଗୁଜରାଟ|ହରିୟାଣା|ହିମାଚଳ ପ୍ରଦେଶ|ଜମ୍ମୁ ଓ କାଶ୍ମୀର|ଝାଡ଼ଖଣ୍ଡ|କର୍ଣ୍ଣାଟକ|କେରଳ|ମଧ୍ୟ ପ୍ରଦେଶ|ମହାରାଷ୍ଟ୍ର|ମେଘାଳୟ|ନାଗାଲାଣ୍ଡ|ଓଡ଼ିଶା|ପଞ୍ଜାବ|ରାଜସ୍ଥାନ|ତାମିଲନାଡୁ|ତେଲେଙ୍ଗାନା|ତ୍ରିପୁରା|ଉତ୍ତର ପ୍ରଦେଶ|ଉତ୍ତରାଖଣ୍ଡ|ପଶ୍ଚିମବଙ୍ଗ',
  pa: 'ਅੰਡੇਮਾਨ ਅਤੇ ਨਿਕੋਬਾਰ ਟਾਪੂ|ਆਂਧਰਾ ਪ੍ਰਦੇਸ਼|ਅਸਾਮ|ਬਿਹਾਰ|ਚੰਡੀਗੜ੍ਹ|ਛੱਤੀਸਗੜ੍ਹ|ਦਿੱਲੀ|ਗੁਜਰਾਤ|ਹਰਿਆਣਾ|ਹਿਮਾਚਲ ਪ੍ਰਦੇਸ਼|ਜੰਮੂ ਅਤੇ ਕਸ਼ਮੀਰ|ਝਾਰਖੰਡ|ਕਰਨਾਟਕ|ਕੇਰਲ|ਮੱਧ ਪ੍ਰਦੇਸ਼|ਮਹਾਰਾਸ਼ਟਰ|ਮੇਘਾਲਿਆ|ਨਾਗਾਲੈਂਡ|ਓਡੀਸ਼ਾ|ਪੰਜਾਬ|ਰਾਜਸਥਾਨ|ਤਾਮਿਲਨਾਡੂ|ਤੇਲੰਗਾਨਾ|ਤ੍ਰਿਪੁਰਾ|ਉੱਤਰ ਪ੍ਰਦੇਸ਼|ਉੱਤਰਾਖੰਡ|ਪੱਛਮੀ ਬੰਗਾਲ',
  ta: 'அந்தமான் நிக்கோபார் தீவுகள்|ஆந்திரப் பிரதேசம்|அசாம்|பீகார்|சண்டிகர்|சத்தீஸ்கர்|டெல்லி|குஜராத்|ஹரியானா|இமாச்சலப் பிரதேசம்|ஜம்மு காஷ்மீர்|ஜார்கண்ட்|கர்நாடகா|கேரளா|மத்தியப் பிரதேசம்|மகாராஷ்டிரா|மேகாலயா|நாகாலாந்து|ஒடிசா|பஞ்சாப்|ராஜஸ்தான்|தமிழ்நாடு|தெலங்கானா|திரிபுரா|உத்தரப் பிரதேசம்|உத்தராகண்ட்|மேற்கு வங்காளம்',
  te: 'అండమాన్ నికోబార్ దీవులు|ఆంధ్ర ప్రదేశ్|అస్సాం|బీహార్|చండీగఢ్|ఛత్తీస్‌గఢ్|ఢిల్లీ|గుజరాత్|హర్యానా|హిమాచల్ ప్రదేశ్|జమ్మూ కాశ్మీర్|జార్ఖండ్|కర్ణాటక|కేరళ|మధ్య ప్రదేశ్|మహారాష్ట్ర|మేఘాలయ|నాగాలాండ్|ఒడిశా|పంజాబ్|రాజస్థాన్|తమిళనాడు|తెలంగాణ|త్రిపుర|ఉత్తర ప్రదేశ్|ఉత్తరాఖండ్|పశ్చిమ బెంగాల్',
  kn: 'ಅಂಡಮಾನ್ ಮತ್ತು ನಿಕೋಬಾರ್ ದ್ವೀಪಗಳು|ಆಂಧ್ರ ಪ್ರದೇಶ|ಅಸ್ಸಾಂ|ಬಿಹಾರ|ಚಂಡೀಗಢ|ಛತ್ತೀಸ್‌ಗಢ|ದೆಹಲಿ|ಗುಜರಾತ್|ಹರಿಯಾಣ|ಹಿಮಾಚಲ ಪ್ರದೇಶ|ಜಮ್ಮು ಮತ್ತು ಕಾಶ್ಮೀರ|ಜಾರ್ಖಂಡ್|ಕರ್ನಾಟಕ|ಕೇರಳ|ಮಧ್ಯ ಪ್ರದೇಶ|ಮಹಾರಾಷ್ಟ್ರ|ಮೇಘಾಲಯ|ನಾಗಾಲ್ಯಾಂಡ್|ಒಡಿಶಾ|ಪಂಜಾಬ್|ರಾಜಸ್ಥಾನ|ತಮಿಳುನಾಡು|ತೆಲಂಗಾಣ|ತ್ರಿಪುರ|ಉತ್ತರ ಪ್ರದೇಶ|ಉತ್ತರಾಖಂಡ|ಪಶ್ಚಿಮ ಬಂಗಾಳ',
  ml: 'ആൻഡമാൻ നിക്കോബാർ ദ്വീപുകൾ|ആന്ധ്രാപ്രദേശ്|അസം|ബീഹാർ|ചണ്ഡീഗഡ്|ഛത്തീസ്ഗഡ്|ഡൽഹി|ഗുജറാത്ത്|ഹരിയാന|ഹിമാചൽ പ്രദേശ്|ജമ്മു കശ്മീർ|ജാർഖണ്ഡ്|കർണാടക|കേരളം|മധ്യപ്രദേശ്|മഹാരാഷ്ട്ര|മേഘാലയ|നാഗാലാൻഡ്|ഒഡീഷ|പഞ്ചാബ്|രാജസ്ഥാൻ|തമിഴ്‌നാട്|തെലങ്കാന|ത്രിപുര|ഉത്തർപ്രദേശ്|ഉത്തരാഖണ്ഡ്|പശ്ചിമ ബംഗാൾ'
};

const MONTH_NAMES = {
  en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec',
  hi: 'जन फर मार्च अप्रैल मई जून जुलाई अग सित अक्तू नव दिस',
  mr: 'जाने फेब्रु मार्च एप्रिल मे जून जुलै ऑग सप्टें ऑक्टो नोव्हें डिसें',
  gu: 'જાન્યુ ફેબ્રુ માર્ચ એપ્રિલ મે જૂન જુલાઈ ઑગ સપ્ટે ઑક્ટો નવે ડિસે',
  bn: 'জানু ফেব্রু মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টে অক্টো নভে ডিসে',
  as: 'জানু ফেব্ৰু মাৰ্চ এপ্ৰিল মে জুন জুলাই আগষ্ট ছেপ্তে অক্টো নৱে ডিচে',
  or: 'ଜାନୁ ଫେବୃ ମାର୍ଚ୍ଚ ଅପ୍ରେଲ ମଇ ଜୁନ ଜୁଲାଇ ଅଗଷ୍ଟ ସେପ୍ଟେ ଅକ୍ଟୋ ନଭେ ଡିସେ',
  pa: 'ਜਨ ਫਰ ਮਾਰਚ ਅਪ੍ਰੈਲ ਮਈ ਜੂਨ ਜੁਲਾਈ ਅਗ ਸਤੰ ਅਕਤੂ ਨਵੰ ਦਸੰ',
  ta: 'ஜன பிப் மார் ஏப் மே ஜூன் ஜூலை ஆக செப் அக் நவ டிச',
  te: 'జన ఫిబ్ర మార్చి ఏప్రి మే జూన్ జులై ఆగ సెప్టెం అక్టో నవం డిసెం',
  kn: 'ಜನ ಫೆಬ್ರ ಮಾರ್ಚ್ ಏಪ್ರಿ ಮೇ ಜೂನ್ ಜುಲೈ ಆಗ ಸೆಪ್ಟೆಂ ಅಕ್ಟೋ ನವೆಂ ಡಿಸೆಂ',
  ml: 'ജനു ഫെബ്രു മാർച്ച് ഏപ്രി മേയ് ജൂൺ ജൂലൈ ഓഗ സെപ്റ്റം ഒക്ടോ നവം ഡിസം'
};

// Sunday first, only for the languages that browsers have no weekday names for
const WEEKDAY_NAMES = { as: 'দে সো ম বু বৃ শু শ', or: 'ର ସୋ ମ ବୁ ଗୁ ଶୁ ଶ' };

// Words that the spelling rules would get wrong, in Devanagari
const WORDS = {
  apmc: 'एपीएमसी', market: 'मार्केट', mandi: 'मंडी', krushi: 'कृषि', krishi: 'कृषि', upaj: 'उपज', samiti: 'समिति', sub: 'सब', yard: 'यार्ड',
  'f&v': 'एफ एंड वी', f: 'एफ', v: 'वी', and: 'एंड', grain: 'ग्रेन', veg: 'वेज', vegetable: 'वेजिटेबल', fruit: 'फ्रूट', shree: 'श्री', shri: 'श्री',
  sri: 'श्री', north: 'नार्थ', south: 'साउथ', east: 'ईस्ट', west: 'वेस्ट', middle: 'मिडल', city: 'सिटी', road: 'रोड', new: 'न्यू', ist: 'आईएसटी',
  agmarknet: 'एगमार्कनेट', vfpck: 'वीएफपीसीके', nashik: 'नाशिक', nasik: 'नासिक', pune: 'पुणे', mumbai: 'मुंबई', delhi: 'दिल्ली', nagpur: 'नागपुर',
  indore: 'इंदौर', bhopal: 'भोपाल', jaipur: 'जयपुर', lucknow: 'लखनऊ', kanpur: 'कानपुर', rameshwar: 'रामेश्वर'
};

// Common endings of place names
const SUFFIXES = [['gaon', 'गांव'], ['nagar', 'नगर'], ['pally', 'पल्ली'], ['palli', 'पल्ली'], ['garh', 'गढ'], ['ganj', 'गंज'],
  ['abad', 'ाबाद'], ['wadi', 'वाडी'], ['pur', 'पुर'], ['pet', 'पेट']];

const CONSONANTS = [['zh', 'ऴ'], ['chh', 'छ'], ['ksh', 'क्ष'], ['ch', 'च'], ['kh', 'ख'], ['gh', 'घ'], ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'],
  ['bh', 'भ'], ['sh', 'श'], ['tt', 'ट्ट'], ['dd', 'ड्ड'], ['ck', 'क'], ['b', 'ब'], ['c', 'क'], ['d', 'द'], ['f', 'फ'], ['g', 'ग'], ['h', 'ह'],
  ['j', 'ज'], ['k', 'क'], ['l', 'ल'], ['m', 'म'], ['n', 'न'], ['p', 'प'], ['q', 'क'], ['r', 'र'], ['s', 'स'], ['t', 'त'], ['v', 'व'],
  ['w', 'व'], ['x', 'क्स'], ['y', 'य'], ['z', 'ज']];

// [spelling, letter at the start of a syllable, vowel sign after a consonant]
const VOWELS = [['aa', 'आ', 'ा'], ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'], ['ee', 'ई', 'ी'], ['ii', 'ई', 'ी'], ['oo', 'ऊ', 'ू'], ['ou', 'औ', 'ौ'],
  ['a', 'अ', ''], ['e', 'ए', 'े'], ['i', 'इ', 'ि'], ['o', 'ओ', 'ो'], ['u', 'उ', 'ु']];

function spell(word) {
  let out = '', i = 0, afterConsonant = false;
  while (i < word.length) {
    const rest = word.slice(i);
    // y at the end of a word, after a consonant, sounds like "ee"
    if (rest === 'y' && afterConsonant) return out + 'ी';
    const vowel = VOWELS.find(v => rest.startsWith(v[0]));
    if (vowel) {
      const last = i + vowel[0].length === word.length;
      if (!afterConsonant) out += vowel[1];
      else if (last && vowel[0] === 'a') out += 'ा';
      else if (last && vowel[0] === 'i') out += 'ी';
      else out += vowel[2];
      i += vowel[0].length;
      afterConsonant = false;
      continue;
    }
    // n or m before another consonant is written as a dot above
    if (!afterConsonant && i > 0 && /^(n[bcdgjkpqstz]|m[bp])/.test(rest)) { out += 'ं'; i += 1; continue; }
    const consonant = CONSONANTS.find(c => rest.startsWith(c[0]));
    if (!consonant) { i += 1; continue; }
    if (afterConsonant) out += '्';
    out += consonant[1];
    i += consonant[0].length;
    afterConsonant = true;
  }
  return out;
}

function devanagari(word) {
  if (WORDS[word]) return WORDS[word];
  for (const [end, written] of SUFFIXES) {
    if (word.length > end.length + 2 && word.endsWith(end)) {
      let stem = word.slice(0, -end.length);
      // "abad" begins with a vowel sign, so it joins the stem's last consonant
      if (end === 'abad') return /[aeiou]$/.test(stem) ? spell(word) : spell(stem) + written;
      return spell(stem) + written;
    }
  }
  return spell(word);
}

// Tamil has fewer consonants than Devanagari
const TAMIL = { 'ख': 'क', 'ग': 'क', 'घ': 'क', 'छ': 'च', 'झ': 'ज', 'ठ': 'ट', 'ड': 'ट', 'ढ': 'ट', 'थ': 'त', 'द': 'त', 'ध': 'त',
  'फ': 'प', 'ब': 'प', 'भ': 'प', 'श': 'ष' };

function toScript(text, lang) {
  if (lang !== 'ta' && lang !== 'ml') text = text.replace(/ऴ/g, 'झ');
  if (lang === 'ta') text = text.replace(/ृ/g, '्रु').replace(/ं(?=[पब])/g, 'म्').replace(/ं/g, 'न्').replace(/[खगघछझठडढथदधफबभश]/g, c => TAMIL[c]);
  if (lang === 'bn' || lang === 'as') text = text.replace(/व/g, 'ब');
  if (lang === 'or') text = text.replace(/व/g, 'ब');
  if (lang === 'pa') text = text.replace(/ृ/g, '्रि').replace(/क्ष/g, 'कश').replace(/्(?![रहव])/g, '');
  let out = text.replace(/[ऀ-ॣ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x900 + SCRIPT[lang]));
  // In the southern scripts a final consonant needs a mark to stay silent
  if (['ta', 'te', 'kn', 'ml'].includes(lang) && /[क-ह]$/.test(text)) out += String.fromCharCode(0x94D - 0x900 + SCRIPT[lang]);
  if (lang === 'as') out = out.replace(/র/g, 'ৰ');
  return out;
}

const nativeDigits = (text, lang) => (lang === 'en' ? text : text.replace(/[0-9]/g, d => String.fromCharCode(SCRIPT[lang] + 0x66 + Number(d))));

// Native digits back to 0-9, for reading what the user typed
const asciiDigits = text => text.replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g,
  c => String((c.charCodeAt(0) & 0x7F) - 0x66));

const cache = new Map();

// Any English words and digits in a piece of text, in the chosen language
function localizeText(text, lang) {
  if (lang === 'en') return text;
  const key = lang + '|' + text;
  if (!cache.has(key)) {
    const names = STATE_NAMES[lang].split('|');
    let out = text;
    STATES.forEach((state, i) => { out = out.split(state).join(names[i]); });
    out = out.replace(/[A-Za-z]+(?:&[A-Za-z]+)*/g, w => toScript(devanagari(w.toLowerCase()), lang));
    cache.set(key, nativeDigits(out, lang));
  }
  return cache.get(key);
}

// Rewrite everything on screen. Option values and element ids are left alone.
function localizePage(root, lang) {
  if (lang === 'en') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentNode.nodeName !== 'NOSCRIPT' && /[A-Za-z0-9]/.test(node.nodeValue)) node.nodeValue = localizeText(node.nodeValue, lang);
  }
  for (const el of root.querySelectorAll('[title]')) el.title = localizeText(el.title, lang);
}
