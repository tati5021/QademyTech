import type { SiteLanguage } from '@qademy/shared';

/**
 * The course player in other languages (FR-ADV-008).
 *
 * The player's own files (js/player.js of a course package, and Qademy's in this folder) write English on the page. This
 * script, served as qademy-language-<code>.js, puts the translation in as they write it. The course itself stays as its
 * instructor wrote it: pages, titles, quiz questions and options, code and what a program prints are left alone.
 * {n} stands for a number, {name} for any text.
 */
const HINDI: Record<string, string> = {
  Summary: 'सारांश',
  'Written by AI from this lecture. It can have mistakes.': 'यह इस लेक्चर से AI ने लिखा है। इसमें गलतियाँ हो सकती हैं।',
  // The bar, the contents and the footer
  'Course contents': 'कोर्स की विषय-सूची',
  'Show course contents': 'कोर्स की विषय-सूची दिखाएँ',
  'Hide course contents': 'कोर्स की विषय-सूची छिपाएँ',
  'Loading…': 'लोड हो रहा है…',
  'Previous page': 'पिछला पेज',
  'Next page': 'अगला पेज',
  Prev: 'पिछला',
  Next: 'अगला',
  'Page {n} of {m}': 'पेज {m} में से {n}',
  Breadcrumb: 'आप यहाँ हैं',
  Module: 'मॉड्यूल',
  Course: 'कोर्स',
  'Course · {n}%': 'कोर्स · {n}%',
  'Estimated time': 'अनुमानित समय',
  '{n} min': '{n} मिनट',
  '{n} h': '{n} घंटे',
  '{n} h {m} min': '{n} घंटे {m} मिनट',
  Quiz: 'क्विज़',
  Lab: 'लैब',
  LAB: 'लैब',
  Test: 'टेस्ट',
  Hide: 'छिपाएँ',
  Show: 'दिखाएँ',
  'Text size': 'अक्षरों का आकार',
  'Colour theme': 'रंग थीम',
  Theme: 'थीम',
  System: 'सिस्टम',
  'Follows your device': 'आपके डिवाइस के अनुसार',
  Light: 'हल्की',
  'Qademy light': 'Qademy की हल्की थीम',
  Dark: 'गहरी',
  'Easy on the eyes': 'आँखों के लिए आरामदायक',
  'High contrast': 'ज़्यादा कंट्रास्ट',
  'Maximum legibility': 'सबसे साफ़ पढ़ने योग्य',
  // The code editor
  'Code editor': 'कोड एडिटर',
  'Hide code': 'कोड छिपाएँ',
  'Show code': 'कोड दिखाएँ',
  'Hide the code editor': 'कोड एडिटर छिपाएँ',
  'Show the code editor': 'कोड एडिटर दिखाएँ',
  'Show code editor': 'कोड एडिटर दिखाएँ',
  'Drag to resize': 'आकार बदलने के लिए खींचें',
  'Drag to resize the editor and console (double-click to reset)': 'एडिटर और कंसोल का आकार बदलने के लिए खींचें (पहले जैसा करने के लिए डबल-क्लिक करें)',
  'Drag to resize the console and preview (double-click to reset)': 'कंसोल और प्रीव्यू का आकार बदलने के लिए खींचें (पहले जैसा करने के लिए डबल-क्लिक करें)',
  Run: 'चलाएँ',
  'Run (Ctrl+Enter)': 'चलाएँ (Ctrl+Enter)',
  Stop: 'रोकें',
  'Stop the running code': 'चल रहा कोड रोकें',
  Copy: 'कॉपी करें',
  'Copy code': 'कोड कॉपी करें',
  'Copy the code in this file': 'इस फ़ाइल का कोड कॉपी करें',
  Download: 'डाउनलोड करें',
  'Download as .py': '.py फ़ाइल के रूप में डाउनलोड करें',
  'Download this file': 'यह फ़ाइल डाउनलोड करें',
  'Download all files as one .zip': 'सभी फ़ाइलें एक .zip में डाउनलोड करें',
  Reset: 'रीसेट करें',
  'Restore the starting code': 'शुरुआती कोड वापस लाएँ',
  Solution: 'हल',
  'Show the sample solution': 'नमूना हल दिखाएँ',
  Hint: 'संकेत',
  'Show a hint': 'संकेत दिखाएँ',
  'Close the hint': 'संकेत बंद करें',
  Close: 'बंद करें',
  'Load into editor': 'एडिटर में लोड करें',
  'Project files': 'प्रोजेक्ट की फ़ाइलें',
  'Pop out': 'अलग विंडो में खोलें',
  'Open this code in a separate browser window': 'यह कोड ब्राउज़र की अलग विंडो में खोलें',
  'Open in a separate browser window': 'ब्राउज़र की अलग विंडो में खोलें',
  Console: 'कंसोल',
  'Make the console taller': 'कंसोल ऊँचा करें',
  'Make the console shorter': 'कंसोल छोटा करें',
  Wrap: 'लाइनें मोड़ें',
  'Wrap long output lines': 'आउटपुट की लंबी लाइनें मोड़ें',
  'Stop wrapping (scroll sideways instead)': 'लाइनें न मोड़ें (इसके बजाय दाएँ-बाएँ स्क्रॉल करें)',
  Clear: 'साफ़ करें',
  'Clear the console': 'कंसोल साफ़ करें',
  'Scroll up': 'ऊपर स्क्रॉल करें',
  'Scroll down': 'नीचे स्क्रॉल करें',
  'Scroll left': 'बाएँ स्क्रॉल करें',
  'Scroll right': 'दाएँ स्क्रॉल करें',
  Preview: 'प्रीव्यू',
  'Full screen': 'पूरी स्क्रीन',
  'Show the preview full screen (Esc to leave)': 'प्रीव्यू पूरी स्क्रीन पर दिखाएँ (बाहर आने के लिए Esc)',
  'Show the preview in a separate browser window': 'प्रीव्यू ब्राउज़र की अलग विंडो में दिखाएँ',
  'Preview of the page your code builds': 'आपके कोड से बने पेज का प्रीव्यू',
  'The preview is showing in the pop-out window.': 'प्रीव्यू अलग विंडो में दिख रहा है।',
  "Full screen isn't available here": 'यहाँ पूरी स्क्रीन उपलब्ध नहीं है',
  'Copied to clipboard': 'क्लिपबोर्ड पर कॉपी हो गया',
  Copied: 'कॉपी हो गया',
  'Copied {name} to the clipboard': '{name} क्लिपबोर्ड पर कॉपी हो गया',
  'Starting code restored': 'शुरुआती कोड वापस आ गया',
  'Sample solution loaded – press Reset to go back': 'नमूना हल लोड हो गया – वापस जाने के लिए “रीसेट करें” दबाएँ',
  'Hint loaded into {name} – press Reset for the starting code': 'संकेत {name} में लोड हो गया – शुरुआती कोड के लिए “रीसेट करें” दबाएँ',
  'Show the sample solution? Your current code will be replaced.': 'नमूना हल दिखाएँ? आपका मौजूदा कोड बदल जाएगा।',
  'Python ready': 'Python तैयार है',
  'JavaScript ready': 'JavaScript तैयार है',
  'Loading Python (first run only)…': 'Python लोड हो रहा है (सिर्फ़ पहली बार)…',
  'Press ▶ Run (or Ctrl+Enter) to run the code.': 'कोड चलाने के लिए ▶ चलाएँ (या Ctrl+Enter) दबाएँ।',
  'Your saved version of this code was restored. Press Reset for the original.': 'इस कोड का आपका सहेजा हुआ रूप वापस लाया गया है। मूल कोड के लिए “रीसेट करें” दबाएँ।',
  'Program finished': 'प्रोग्राम पूरा हुआ',
  'Program finished with exit code {n}': 'प्रोग्राम पूरा हुआ, एग्ज़िट कोड {n}',
  "Compilation failed: the program didn't run": 'कंपाइल नहीं हुआ: प्रोग्राम नहीं चला',
  'Python could not be loaded. Running code needs an internet connection the first time (the Python engine is downloaded into the browser). You can also copy the code into IDLE.':
    'Python लोड नहीं हो सका। पहली बार कोड चलाने के लिए इंटरनेट कनेक्शन चाहिए (Python का इंजन ब्राउज़र में डाउनलोड होता है)। आप कोड को IDLE में भी कॉपी कर सकते हैं।',
  'Stopped: the code ran too long. Check for an endless loop.': 'रोका गया: कोड बहुत देर तक चला। देखें कि कहीं कोई लूप अंतहीन तो नहीं।',
  'Stopped.': 'रोका गया।',
  'Your browser blocked the pop-up window. Allow pop-ups for this page and try again.': 'आपके ब्राउज़र ने पॉप-अप विंडो रोक दी। इस पेज के लिए पॉप-अप की अनुमति दें और फिर कोशिश करें।',
  // Example code
  Output: 'आउटपुट',
  'Example code': 'उदाहरण कोड',
  'Hide this code': 'यह कोड छिपाएँ',
  'Show this code': 'यह कोड दिखाएँ',
  Check: 'जाँचें',
  'Run this example': 'यह उदाहरण चलाएँ',
  'Check this JSON': 'यह JSON जाँचें',
  'Show this page': 'यह पेज दिखाएँ',
  'Run this example: {name}, in a box where you can change it': 'यह उदाहरण चलाएँ: {name}, एक बॉक्स में जहाँ आप इसे बदल सकते हैं',
  'Check this JSON: {name}, in a box where you can change it': 'यह JSON जाँचें: {name}, एक बॉक्स में जहाँ आप इसे बदल सकते हैं',
  'Show this page: {name}, in a box where you can change it': 'यह पेज दिखाएँ: {name}, एक बॉक्स में जहाँ आप इसे बदल सकते हैं',
  'Try it yourself in {name}': '{name} में खुद आज़माएँ',
  'Try it yourself': 'खुद आज़माएँ',
  'Put the example back as it was': 'उदाहरण पहले जैसा करें',
  'Input for the program (one line for each input it reads)': 'प्रोग्राम के लिए इनपुट (हर इनपुट के लिए एक लाइन)',
  'Input for the program': 'प्रोग्राम के लिए इनपुट',
  'The page your code builds': 'आपके कोड से बना पेज',
  'Press ▶ Run to see what it does. You can change the code and run it again.': 'यह क्या करता है, यह देखने के लिए ▶ चलाएँ दबाएँ। आप कोड बदलकर फिर चला सकते हैं।',
  'Press ✓ Check to check the JSON. You can change it and check it again.': 'JSON जाँचने के लिए ✓ जाँचें दबाएँ। आप उसे बदलकर फिर जाँच सकते हैं।',
  'This program reads input: type it in “Input for the program” above, one line for each input, then press ▶ Run.':
    'यह प्रोग्राम इनपुट पढ़ता है: उसे ऊपर “प्रोग्राम के लिए इनपुट” में लिखें, हर इनपुट के लिए एक लाइन, फिर ▶ चलाएँ दबाएँ।',
  '{name} code you can edit': '{name} कोड, जिसे आप बदल सकते हैं',
  '{name} · you can change it and run it again': '{name} · आप इसे बदलकर फिर चला सकते हैं',
  '{name} · you can change it and check it again': '{name} · आप इसे बदलकर फिर जाँच सकते हैं',
  'Use this data in JavaScript': 'यह डेटा JavaScript में इस्तेमाल करें',
  'Work with this data in a JavaScript box': 'JavaScript बॉक्स में इस डेटा पर काम करें',
  'Write some JSON and check it': 'थोड़ा JSON लिखें और जाँचें',
  'Write a little code to test your understanding': 'अपनी समझ परखने के लिए थोड़ा कोड लिखें',
  'Running…': 'चल रहा है…',
  'Loading Python: the first run takes a few seconds…': 'Python लोड हो रहा है: पहली बार में कुछ सेकंड लगते हैं…',
  Done: 'हो गया',
  Stopped: 'रोका गया',
  'Shown below': 'नीचे दिखाया गया है',
  'Stopped: the program ran for more than {n} seconds. Is there an endless loop?': 'रोका गया: प्रोग्राम {n} सेकंड से ज़्यादा चला। क्या कोई लूप अंतहीन है?',
  'The program printed too much. Is there an endless loop?': 'प्रोग्राम ने बहुत ज़्यादा आउटपुट दिया। क्या कोई लूप अंतहीन है?',
  // Quizzes
  '{n}/{m} answered': '{m} में से {n} के उत्तर दिए',
  'No time limit': 'समय सीमा नहीं',
  'Time left {name}': 'बचा समय {name}',
  Questions: 'प्रश्न',
  'Time limit': 'समय सीमा',
  '{n} minutes': '{n} मिनट',
  'No limit': 'कोई सीमा नहीं',
  'Pass mark': 'पास होने के अंक',
  'Your best score': 'आपका सबसे अच्छा स्कोर',
  'Start quiz': 'क्विज़ शुरू करें',
  'Start test': 'टेस्ट शुरू करें',
  'Start {name}': '{name} शुरू करें',
  'Your result': 'आपका परिणाम',
  'Passed – {n} of {m} correct': 'पास – {m} में से {n} सही',
  'Not passed yet – {n} of {m} correct': 'अभी पास नहीं हुए – {m} में से {n} सही',
  'Well done. Review your answers or carry on with the course.': 'बहुत बढ़िया। अपने उत्तर देखें या कोर्स आगे बढ़ाएँ।',
  'You need {n}% to pass. Review the explanations, revisit the lessons and try again.': 'पास होने के लिए {n}% चाहिए। स्पष्टीकरण देखें, पाठ दोहराएँ और फिर कोशिश करें।',
  'Review answers': 'उत्तर देखें',
  'Try again': 'फिर कोशिश करें',
  'Question {n} of {m}': 'प्रश्न {m} में से {n}',
  Submit: 'जमा करें',
  'Marking…': 'जाँच हो रही है…',
  'Back to result': 'परिणाम पर वापस जाएँ',
  'Type the answer that fills the blank.': 'वह उत्तर लिखें जो खाली जगह भरता है।',
  'Choose the option that fills the gap.': 'वह विकल्प चुनें जो खाली जगह भरता है।',
  'Select {n} answers.': '{n} उत्तर चुनें।',
  'Select one answer.': 'एक उत्तर चुनें।',
  'Your answer': 'आपका उत्तर',
  Correct: 'सही',
  'Correct answer': 'सही उत्तर',
  'Correct answer: {name}': 'सही उत्तर: {name}',
  'Why:': 'क्यों:',
  '{n} question(s) are unanswered. Submit anyway?': '{n} प्रश्नों के उत्तर बाकी हैं। फिर भी जमा करें?',
  'Time ran out before your answers reached us, so this try scores 0%.': 'आपके उत्तर हम तक पहुँचने से पहले समय खत्म हो गया, इसलिए इस बार का स्कोर 0% है।',
  'Your answers could not be sent. Check your connection and submit again.': 'आपके उत्तर भेजे नहीं जा सके। अपना कनेक्शन जाँचें और फिर जमा करें।',
  // Checks of a coding exercise
  'Check your code': 'अपना कोड जाँचें',
  'Check my code': 'मेरा कोड जाँचें',
  'Your program is run once for each check below. Pass them all to complete this page.': 'नीचे दी गई हर जाँच के लिए आपका प्रोग्राम एक बार चलाया जाता है। यह पेज पूरा करने के लिए सभी जाँचें पास करें।',
  'Your program is run once for each check below. This is a preview, so nothing is recorded.': 'नीचे दी गई हर जाँच के लिए आपका प्रोग्राम एक बार चलाया जाता है। यह प्रीव्यू है, इसलिए कुछ दर्ज नहीं होता।',
  Solved: 'हल हो गया',
  'Hidden check: you only see whether it passes.': 'छिपी हुई जाँच: आपको सिर्फ़ यह दिखता है कि वह पास हुई या नहीं।',
  Input: 'इनपुट',
  'Expected output': 'अपेक्षित आउटपुट',
  'Expected somewhere in the output': 'आउटपुट में कहीं यह होना चाहिए',
  'Your output': 'आपका आउटपुट',
  '(nothing)': '(कुछ नहीं)',
  '{n} more check for learners enrolled in the course.': 'कोर्स में नामांकित शिक्षार्थियों के लिए {n} और जाँच।',
  '{n} more checks for learners enrolled in the course.': 'कोर्स में नामांकित शिक्षार्थियों के लिए {n} और जाँचें।',
  'Checking…': 'जाँच हो रही है…',
  'Loading Python: the first check takes a few seconds…': 'Python लोड हो रहा है: पहली जाँच में कुछ सेकंड लगते हैं…',
  Passed: 'पास',
  'Not passed': 'पास नहीं हुई',
  'All checks passed: this page is complete.': 'सभी जाँचें पास हुईं: यह पेज पूरा हो गया।',
  'All checks passed.': 'सभी जाँचें पास हुईं।',
  '{n} of {m} checks passed.': '{m} में से {n} जाँचें पास हुईं।',
  'The program asked for more input than this check gives.': 'प्रोग्राम ने इस जाँच में दिए गए इनपुट से ज़्यादा माँगा।',
  'Not run, because an earlier check had to be stopped.': 'नहीं चलाया गया, क्योंकि पहले की एक जाँच रोकनी पड़ी।',
  'Python could not be loaded. Checking needs an internet connection.': 'Python लोड नहीं हो सका। जाँच के लिए इंटरनेट कनेक्शन चाहिए।',
  'Your code could not be started. Check your connection and try again.': 'आपका कोड शुरू नहीं हो सका। अपना कनेक्शन जाँचें और फिर कोशिश करें।',
  'Your results could not be sent. Check your connection and try again.': 'आपके परिणाम भेजे नहीं जा सके। अपना कनेक्शन जाँचें और फिर कोशिश करें।',
  'Your results could not be sent. Try again.': 'आपके परिणाम भेजे नहीं जा सके। फिर कोशिश करें।',
  // Videos
  'Mark as complete': 'पूरा हुआ चिह्नित करें',
  Completed: 'पूरा हुआ',
  'Watched {n}%. The page completes at {m}%.': '{n}% देखा। {m}% पर यह पेज पूरा होगा।',
  'Not saved. Check your connection and try again.': 'सहेजा नहीं गया। अपना कनेक्शन जाँचें और फिर कोशिश करें।',
  Video: 'वीडियो',
  'Video player: {name}. Space plays or pauses; arrows seek and change the volume; F is full screen; C turns captions on or off.':
    'वीडियो प्लेयर: {name}. Space से चलाएँ या रोकें; तीर वाली कुंजियों से आगे-पीछे जाएँ और आवाज़ बदलें; F से पूरी स्क्रीन; C से कैप्शन चालू या बंद करें।',
  Play: 'चलाएँ',
  Pause: 'रोकें',
  Seek: 'वीडियो में जगह बदलें',
  'Back 10 seconds': '10 सेकंड पीछे',
  'Back 10 s (J)': '10 सेकंड पीछे (J)',
  'Forward 10 seconds': '10 सेकंड आगे',
  'Forward 10 s (L)': '10 सेकंड आगे (L)',
  Mute: 'आवाज़ बंद करें',
  Unmute: 'आवाज़ चालू करें',
  Volume: 'आवाज़',
  Speed: 'गति',
  'Speed (< and >)': 'गति (< और >)',
  Quality: 'क्वालिटी',
  Auto: 'अपने आप',
  'Auto ({n}p)': 'अपने आप ({n}p)',
  Captions: 'कैप्शन',
  'Captions (C)': 'कैप्शन (C)',
  'Captions off': 'कैप्शन बंद',
  'Full screen (F)': 'पूरी स्क्रीन (F)',
  'Exit full screen': 'पूरी स्क्रीन से बाहर आएँ',
  'The video could not be loaded. Check your connection and reload the page.': 'वीडियो लोड नहीं हो सका। अपना कनेक्शन जाँचें और पेज फिर से लोड करें।',
  'This browser cannot play this video.': 'यह ब्राउज़र यह वीडियो नहीं चला सकता।',
  'This video is on {site}. If you show it, {same} sees your IP address and can keep information on your device.':
    'यह वीडियो {site} पर है। इसे दिखाने पर {same} आपका IP पता देख सकता है और आपके डिवाइस पर जानकारी रख सकता है।',
  'Show the video': 'वीडियो दिखाएँ',
  'Cookie settings (opens in a new tab)': 'कुकी सेटिंग (नए टैब में खुलती है)',
};

const PLAYER_MESSAGES: Partial<Record<SiteLanguage, Record<string, string>>> = { hi: HINDI };

/** The tag for index.html that loads the player's translation; '' for a language it is written in or has none for. */
export const playerLanguageTag = (language: SiteLanguage) => (PLAYER_MESSAGES[language] ? `<script src="qademy-language-${language}.js"></script>\n` : '');

/** The file behind that tag, or null. */
export function playerLanguageJs(file: string): string | null {
  const language = /^qademy-language-([a-z]{2})\.js$/.exec(file)?.[1] as SiteLanguage | undefined;
  const messages = language && Object.hasOwn(PLAYER_MESSAGES, language) ? PLAYER_MESSAGES[language] : undefined;
  return messages ? SCRIPT.replace('__LANGUAGE__', () => JSON.stringify(language)).replace('__MESSAGES__', () => JSON.stringify(messages)) : null;
}

const SCRIPT = String.raw`/* The course player in another language. Served by the API; see apps/api/src/modules/learning/player-language.ts */
(function () {
  "use strict";
  const LANG = __LANGUAGE__, MESSAGES = new Map(Object.entries(__MESSAGES__));
  const PATTERNS = [];
  MESSAGES.forEach((to, from) => {
    if (!from.includes("{")) return;
    const names = [];
    const source = from.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, (_, name) => { names.push(name); return name.length === 1 ? "(\\d+)" : "(.+)"; });
    PATTERNS.push([new RegExp("^" + source + "$"), names, to]);
  });
  // Signs around the words stay: "▶ Run", "Next ›", ">>> Program finished".
  const SIGNS = /^([\s‹›«»<>▲▼◀▶■▴▾▸◂↗⛶✓✗💡]*)([\s\S]*?)([\s‹›«»▴▾▸]*)$/u;
  const lookUp = (text) => {
    if (MESSAGES.has(text)) return MESSAGES.get(text);
    for (const [re, names, to] of PATTERNS) {
      const m = re.exec(text);
      if (m) return to.replace(/\{(\w+)\}/g, (_, name) => m[names.indexOf(name) + 1]);
    }
    return null;
  };
  const translate = (raw) => {
    if (!/[A-Za-z(]/.test(raw)) return null;
    const outer = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw), whole = lookUp(outer[2].replace(/\s+/g, " "));
    if (whole !== null) return outer[1] + whole + outer[3];
    const m = SIGNS.exec(raw), inner = m && lookUp(m[2].replace(/\s+/g, " "));
    return inner ? m[1] + inner + m[3] : null;
  };

  // The bridge compares what it wrote with what is shown.
  window.__qademyTranslate = translate;

  // What the course's instructor wrote, and what a program prints, is not the player's to translate.
  const COURSE = "#lesson, #quiz-view, #toc, pre, code, textarea, #top-title, #mod-label, .file-name, .ftabs, .qc-text, script, style";
  const PLAYERS = ".codebox-head, .tryit-head, .tryit-bar, .tryit-in, .tryit-out .s, .tryit-btn, .qc, .qv, .qv-done, .qv-ask, .qademy-summary > summary, .qademy-summary-note, .lab-badge, .toc-time, .toc-page .tag, " +
    ".quiz-top > span, .quiz-head, .hint, .verdict, .typed-label, .explain > b:first-child, .facts, .quiz-splash button, .quiz-splash .pass, .quiz-splash .fail, .quiz-splash .pass + p, .quiz-splash .fail + p, " +
    ".qademy-quiz-note, #console > .sys, #console > .err";
  const mine = (el) => {
    const course = el.closest(COURSE);
    if (!course) return true;
    if (el.matches(".qc-text")) return el.textContent === "(nothing)";
    if (el.matches(".qc-item > b") && el.textContent !== "Check") return false;
    const own = el.closest(PLAYERS);
    if (own) return own === course || course.contains(own);
    return el.matches(".quiz-splash h1") && el.textContent === "Your result";
  };
  const ATTRIBUTES = ["title", "aria-label", "placeholder"];
  /** The titles of these are the titles of the pages they lead to. */
  const PAGE_LINKS = "#top-prev, #top-next, #foot-prev, #foot-next";

  const text = (node) => {
    const el = node.parentElement;
    if (!el || !node.data.trim() || !mine(el)) return;
    const to = translate(node.data);
    if (to === null || to === node.data) return;
    node.data = to; // not textContent: js/player.js and the bridge watch some of these for new nodes
    if (el.childNodes.length === 1) el.lang = LANG;
  };
  const attribute = (el, name) => {
    const value = el.getAttribute(name);
    if (!value || (name === "title" && el.matches(PAGE_LINKS) && value !== "Previous page" && value !== "Next page")) return;
    if (!el.matches("nav, textarea, #console, .qc-text, .tryit-code") && !mine(el)) return;
    const to = translate(value);
    if (to !== null && to !== value) el.setAttribute(name, to);
  };
  const all = (root) => {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1) return;
    ATTRIBUTES.forEach((name) => {
      if (root.hasAttribute(name)) attribute(root, name);
      root.querySelectorAll("[" + name + "]").forEach((el) => attribute(el, name));
    });
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) text(walk.currentNode);
  };
  all(document.body);
  new MutationObserver((records) => records.forEach((r) => {
    if (r.type === "childList") r.addedNodes.forEach((n) => n.isConnected && all(n));
    else if (r.type === "characterData") text(r.target);
    else attribute(r.target, r.attributeName);
  })).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });

  const ask = window.confirm.bind(window);
  window.confirm = (question) => ask(translate(String(question)) || question);
})();
`;
