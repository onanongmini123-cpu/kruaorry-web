import type { LineId, PaperId, PenColor } from "./model";

/** Every word the whiteboard shows, in Thai and English (เว็บ 2 ภาษา). */
export interface WhiteboardText {
  title: string;
  pageTitle: string;
  pageDescription: string;
  // guest intro (rendered on the server for search engines)
  badge: string;
  heading: string;
  bullets: readonly string[];
  signUp: string;
  signIn: string;
  guestNote: string;
  checking: string;
  // groups
  groupBoard: string;
  groupInsert: string;
  groupLive: string;
  paperButton: string;
  text: string;
  textHint: string;
  image: string;
  imageHint: string;
  templates: string;
  templatesHint: string;
  cover: string;
  coverHint: string;
  shade: string;
  shadeHint: string;
  timer: string;
  savePng: string;
  print: string;
  fullscreen: string;
  fullscreenHint: string;
  exitFullscreen: string;
  hideBar: string;
  showBar: string;
  hideSide: string;
  showSide: string;
  // tools
  pens: string;
  penNames: Record<PenColor, string>;
  pen: (color: string) => string;
  size: string;
  sizeN: (n: number) => string;
  tools: string;
  eraser: string;
  undo: string;
  redo: string;
  clear: string;
  // pages
  page: string;
  pageN: (n: number) => string;
  addPage: string;
  deletePage: string;
  examples: string;
  examplesTitle: string;
  examplesAdded: string;
  welcome: string;
  welcomeClose: string;
  // side cards
  boardCard: string;
  paperSize: string;
  background: string;
  boardNote: string;
  papers: Record<PaperId, string>;
  lines: Record<LineId, string>;
  insertCard: string;
  insertTabs: readonly [string, string, string];
  insertNote: string;
  stampCard: string;
  stampSizes: readonly [string, string, string];
  faint: string;
  stampNotes: { thai: string; latin: string; digits: string; pictures: string; trash: string };
  timerCard: string;
  timerChips: readonly string[];
  stop: string;
  timeUp: string;
  trash: string;
  // dialogs
  cancel: string;
  ok: string;
  textNew: string;
  textEdit: string;
  textPlaceholder: string;
  textSizes: readonly [string, string, string, string];
  color: string;
  textDeleteNote: string;
  clearTitle: string;
  clearBody: string;
  clearOk: string;
  deletePageTitle: (n: number) => string;
  deletePageOk: string;
  printTitle: string;
  printOpen: string;
  printHidden: string;
  // object buttons
  move: string;
  resize: string;
  remove: string;
  editText: string;
  coverTap: string;
  coverRemove: string;
  shadeDrag: string;
  shadeRemove: string;
  // toasts
  inserted: string;
  textPlaced: string;
  imagePlaced: string;
  coverPlaced: string;
  shadePlaced: string;
  deleted: string;
  objDeleted: string;
  faintOn: string;
  faintOff: string;
  fullscreenOn: string;
  storageFull: string;
  imageFailed: string;
  exportFailed: string;
  // gating (WHITEBOARD_GATING)
  upgradeTitle: string;
  upgradePages: string;
  upgradeTemplate: string;
  upgradeExport: string;
  upgradeCta: string;
  continueFree: string;
  locked: string;
  demoBanner: string;
}

export const WHITEBOARD_TEXT: Record<"th" | "en", WhiteboardText> = {
  th: {
    title: "ไวท์บอร์ด",
    pageTitle: "ไวท์บอร์ดออนไลน์สำหรับครู ฟรี | KruAorry",
    pageDescription: "กระดานสอนหน้าห้อง เขียนได้ทั้งไทย อังกฤษ คณิต วิทย์ แทรกตารางหลักเลข นาฬิกา วัฏจักร ปิดคำตอบ ม่าน จับเวลา ใช้ฟรีสำหรับสมาชิก",
    badge: "🧑‍🏫 เครื่องมือครู · ฟรีสำหรับสมาชิก",
    heading: "ไวท์บอร์ดออนไลน์สำหรับสอนหน้าห้อง",
    bullets: [
      "เขียนได้ทั้งไทย อังกฤษ คณิตศาสตร์ และวิทยาศาสตร์",
      "ปากกาแยกสี พยัญชนะ สระ วรรณยุกต์ วางสระและวรรณยุกต์ทับพยัญชนะได้พอดี",
      "กระดานมีเส้นหรือไม่มีเส้น ขนาด A3 A4 แนวตั้งแนวนอน หรือเต็มจอ 16:9",
      "แทรกตารางหลักเลข หน้าปัดนาฬิกา วัฏจักร กราฟ แผนภาพเวนน์ และอีกมาก",
      "พิมพ์ข้อความ ใส่รูป แผ่นปิดคำตอบ ม่านเลื่อนเปิด และจับเวลา",
      "หลายหน้า บันทึกเป็นรูป และพิมพ์ได้",
    ],
    signUp: "สมัครฟรี",
    signIn: "เข้าสู่ระบบ",
    guestNote: "ใช้บัญชีฟรีได้เลย ไม่มีค่าใช้จ่าย · ล็อกอินแล้วกลับมาที่หน้านี้อัตโนมัติ",
    checking: "กำลังเปิดกระดาน…",
    groupBoard: "กระดาน",
    groupInsert: "ใส่ลงกระดาน",
    groupLive: "สอนสด",
    paperButton: "ขนาดและเส้นพื้น",
    text: "ข้อความ",
    textHint: "พิมพ์ข้อความ",
    image: "รูป",
    imageHint: "ใส่รูป (หรือกด Ctrl+V / ลากไฟล์มาวาง)",
    templates: "เทมเพลต",
    templatesHint: "ตารางหลักเลข วัฏจักร กราฟ ฯลฯ",
    cover: "ปิดคำตอบ",
    coverHint: "แผ่นปิดคำตอบ แตะเพื่อเปิด",
    shade: "ม่าน",
    shadeHint: "ม่าน เลื่อนเปิดทีละส่วน",
    timer: "จับเวลา",
    savePng: "บันทึกหน้านี้เป็นรูป",
    print: "พิมพ์หน้านี้",
    fullscreen: "เต็มจอ",
    fullscreenHint: "กระดานเต็มจอ",
    exitFullscreen: "ออกจากเต็มจอ",
    hideBar: "ซ่อนปุ่มด้านบน",
    showBar: "แสดงปุ่ม",
    hideSide: "ซ่อนแผงด้านขวา",
    showSide: "แสดงแผง",
    pens: "ปากกา",
    penNames: { c: "น้ำเงิน", v: "แดง", t: "เขียว", k: "ดำ" },
    pen: (color) => `ปากกา${color}`,
    size: "ขนาด",
    sizeN: (n) => `ขนาดเส้น ${n}`,
    tools: "เครื่องมือ",
    eraser: "ยางลบ",
    undo: "ย้อนกลับ",
    redo: "ทำซ้ำ",
    clear: "ล้างหน้า",
    page: "หน้า",
    pageN: (n) => `หน้า ${n}`,
    addPage: "เพิ่มหน้า",
    deletePage: "ลบหน้านี้",
    examples: "✨ ดูตัวอย่าง",
    examplesTitle: "เพิ่มหน้าตัวอย่าง 3 หน้าต่อท้าย (งานเดิมไม่หาย)",
    examplesAdded: "เพิ่มหน้าตัวอย่างแล้ว · งานเดิมยังอยู่หน้าก่อน ๆ",
    welcome: "ลองเขียนได้เลย · พิมพ์ข้อความ ใส่รูป (Ctrl+V) หรือกด ✨ ดูตัวอย่าง",
    welcomeClose: "ปิดข้อความต้อนรับ",
    boardCard: "📄 กระดาน (หน้านี้)",
    paperSize: "ขนาด",
    background: "พื้น",
    boardNote: "แต่ละหน้าตั้งต่างกันได้ · พิมพ์/บันทึกรูปได้ขนาดตรงตามที่เลือก",
    papers: { wide: "เต็มจอ 16:9", a4p: "A4 แนวตั้ง", a4l: "A4 แนวนอน", a3p: "A3 แนวตั้ง", a3l: "A3 แนวนอน" },
    lines: { blank: "ไม่มีเส้น", th4: "เส้นหัดเขียนไทย", en4: "เส้นหัดเขียน English", grid: "ตาราง", dot: "จุด" },
    insertCard: "➕ แทรกลงกระดาน",
    insertTabs: ["คณิต", "วิทย์", "ภาษา"],
    insertNote: "แตะเพื่อแทรก · ลาก ✥ เพื่อย้าย · ลาก ◢ เพื่อย่อ/ขยาย · ✕ เพื่อลบ · ชี้หรือแตะชิ้นงานให้ปุ่มขึ้น",
    stampCard: "🔤 ตัวอักษรและสัญลักษณ์ (แตะแล้วลากไปวาง)",
    stampSizes: ["เล็ก", "กลาง", "ใหญ่"],
    faint: "ตัวจาง (ให้เขียนตาม)",
    stampNotes: {
      thai: "พยัญชนะสีน้ำเงิน · สระสีแดง · วรรณยุกต์สีเขียว · วางสระ/วรรณยุกต์ทับพยัญชนะได้พอดี",
      latin: "vowels a e i o u สีแดง · consonants สีน้ำเงิน",
      digits: "ตัวเลขสีน้ำเงิน · เครื่องหมายสีแดง",
      pictures: "ลากภาพไปใส่ในกล่องของสิ่งที่แทรก เช่น วัฏจักร ห่วงโซ่อาหาร",
      trash: "ลากชิ้นไปที่ 🗑️ เพื่อลบ",
    },
    timerCard: "⏱️ จับเวลา",
    timerChips: ["30 วิ", "1 นาที", "2", "3", "5 นาที"],
    stop: "หยุด",
    timeUp: "หมดเวลา!",
    trash: "ลากมาที่นี่เพื่อลบ 🗑️",
    cancel: "ยกเลิก",
    ok: "ตกลง",
    textNew: "พิมพ์ข้อความลงกระดาน",
    textEdit: "แก้ข้อความ",
    textPlaceholder: "เช่น ข้อ 1) 25 + 17 = ?",
    textSizes: ["เล็ก", "กลาง", "ใหญ่", "ใหญ่มาก"],
    color: "สี",
    textDeleteNote: "ลบข้อความทั้งหมดแล้วกดตกลง = ลบกล่องนี้",
    clearTitle: "ล้างหน้านี้?",
    clearBody: "เส้น ตัวอักษร และสิ่งที่แทรกในหน้านี้จะหายทั้งหมด",
    clearOk: "ล้างหน้า",
    deletePageTitle: (n) => `ลบหน้า ${n}?`,
    deletePageOk: "ลบหน้า",
    printTitle: "หน้านี้มีแผ่นปิดคำตอบ จะพิมพ์แบบไหน?",
    printOpen: "พิมพ์โดยเปิดคำตอบ",
    printHidden: "พิมพ์แบบซ่อนคำตอบ",
    move: "ลากเพื่อย้าย",
    resize: "ลากเพื่อย่อ/ขยาย",
    remove: "ลบ",
    editText: "แก้ข้อความ",
    coverTap: "❓ แตะเพื่อเปิด",
    coverRemove: "เอาแผ่นปิดออก",
    shadeDrag: "⇕ ลากลงเพื่อเปิด",
    shadeRemove: "เอาม่านออก",
    inserted: "แทรกแล้ว · ปุ่มย้าย/ขยาย/ลบจะซ่อนเอง ชี้หรือแตะชิ้นงานเพื่อให้ขึ้นมา",
    textPlaced: "วางข้อความแล้ว · ลาก ✥ ย้าย ◢ ปรับความกว้าง ✎ แก้",
    imagePlaced: "แทรกรูปแล้ว · วาดทับได้เลย · ลาก ✥ ย้าย ◢ ย่อขยาย",
    coverPlaced: "ลาก ✥ ไปวางทับคำตอบ · แตะแผ่นเพื่อเปิด/ปิด",
    shadePlaced: "ลากแถบสีม่วงลงเพื่อเปิดทีละส่วน",
    deleted: "ลบแล้ว",
    objDeleted: "ลบสิ่งที่แทรกแล้ว",
    faintOn: "ตัวที่วางต่อจากนี้จะเป็นตัวจาง ให้นักเรียนเขียนตาม",
    faintOff: "กลับเป็นตัวปกติ",
    fullscreenOn: "กระดานเต็มจอ · กด Esc หรือ ✕ มุมขวาบนเพื่อออก",
    storageFull: "ที่เก็บในเครื่องเต็มแล้ว ลองลบรูปหรือหน้าที่ไม่ใช้ แล้วลองใหม่",
    imageFailed: "ใส่รูปนี้ไม่ได้ ลองรูปอื่นนะคะ",
    exportFailed: "สร้างรูปไม่สำเร็จ ลองใหม่อีกครั้งนะคะ",
    upgradeTitle: "ใช้ได้ครบกับ Teacher Pro",
    upgradePages: "บัญชีฟรีใช้ได้ 3 หน้า อัปเกรดเป็น Teacher Pro เพื่อเพิ่มหน้าได้ไม่จำกัด",
    upgradeTemplate: "เทมเพลตนี้สำหรับ Teacher Pro",
    upgradeExport: "บัญชีฟรีบันทึกและพิมพ์ได้ มีโลโก้ kruaorry.com · Teacher Pro ไม่มีโลโก้",
    upgradeCta: "ดู Teacher Pro",
    continueFree: "ใช้ต่อแบบมีโลโก้",
    locked: "Pro",
    demoBanner: "โหมดทดสอบ (Preview เท่านั้น) · ข้อมูลเก็บในเครื่องนี้",
  },
  en: {
    title: "Whiteboard",
    pageTitle: "Free online whiteboard for teachers | KruAorry",
    pageDescription: "A classroom whiteboard for the front of the room: write Thai, English, maths and science, insert place-value charts, clocks and cycles, cover answers, use a reveal shade and a timer. Free for members.",
    badge: "🧑‍🏫 Teacher tool · free for members",
    heading: "An online whiteboard for teaching at the front of the class",
    bullets: [
      "Write Thai, English, maths and science",
      "Colour-coded pens and letters: consonants, vowels and Thai tone marks that sit exactly on a letter",
      "Lined or blank boards, A3 and A4 portrait or landscape, or full screen 16:9",
      "Insert place-value charts, clock faces, cycles, graphs, Venn diagrams and more",
      "Type text, add pictures, answer covers, a reveal shade and a timer",
      "Many pages, save as a picture and print",
    ],
    signUp: "Sign up free",
    signIn: "Sign in",
    guestNote: "A free account is all you need · you come back to this page after signing in",
    checking: "Opening the board…",
    groupBoard: "Board",
    groupInsert: "Insert",
    groupLive: "Teach live",
    paperButton: "Size and background",
    text: "Text",
    textHint: "Type text",
    image: "Picture",
    imageHint: "Add a picture (or press Ctrl+V / drop a file)",
    templates: "Templates",
    templatesHint: "Place-value chart, cycle, graphs and more",
    cover: "Cover answer",
    coverHint: "An answer cover: tap to reveal",
    shade: "Shade",
    shadeHint: "A shade that reveals the board bit by bit",
    timer: "Timer",
    savePng: "Save this page as a picture",
    print: "Print this page",
    fullscreen: "Full screen",
    fullscreenHint: "Full-screen board",
    exitFullscreen: "Exit full screen",
    hideBar: "Hide the top buttons",
    showBar: "Show buttons",
    hideSide: "Hide the right panel",
    showSide: "Show panel",
    pens: "Pens",
    penNames: { c: "blue", v: "red", t: "green", k: "black" },
    pen: (color) => `${color} pen`,
    size: "Size",
    sizeN: (n) => `Line size ${n}`,
    tools: "Tools",
    eraser: "Eraser",
    undo: "Undo",
    redo: "Redo",
    clear: "Clear page",
    page: "Page",
    pageN: (n) => `Page ${n}`,
    addPage: "Add a page",
    deletePage: "Delete this page",
    examples: "✨ Examples",
    examplesTitle: "Add 3 example pages at the end (your pages stay)",
    examplesAdded: "Example pages added · your own pages are still before them",
    welcome: "Start writing · type text, paste a picture (Ctrl+V) or tap ✨ Examples",
    welcomeClose: "Close the welcome message",
    boardCard: "📄 Board (this page)",
    paperSize: "Size",
    background: "Background",
    boardNote: "Each page can be set differently · saving and printing use the size you pick",
    papers: { wide: "Full screen 16:9", a4p: "A4 portrait", a4l: "A4 landscape", a3p: "A3 portrait", a3l: "A3 landscape" },
    lines: { blank: "Blank", th4: "Thai handwriting lines", en4: "English handwriting lines", grid: "Grid", dot: "Dots" },
    insertCard: "➕ Insert",
    insertTabs: ["Maths", "Science", "Language"],
    insertNote: "Tap to insert · drag ✥ to move · drag ◢ to resize · ✕ to delete · point at or tap an item to show its buttons",
    stampCard: "🔤 Letters and symbols (tap, then drag into place)",
    stampSizes: ["Small", "Medium", "Large"],
    faint: "Faint (for tracing)",
    stampNotes: {
      thai: "Consonants blue · vowels red · tone marks green · vowels and tone marks sit exactly on a consonant",
      latin: "vowels a e i o u red · consonants blue",
      digits: "Digits blue · signs red",
      pictures: "Drag pictures into the boxes of an inserted template, like a cycle or a food chain",
      trash: "Drag an item to 🗑️ to delete it",
    },
    timerCard: "⏱️ Timer",
    timerChips: ["30 s", "1 min", "2", "3", "5 min"],
    stop: "Stop",
    timeUp: "Time's up!",
    trash: "Drop here to delete 🗑️",
    cancel: "Cancel",
    ok: "OK",
    textNew: "Type text onto the board",
    textEdit: "Edit text",
    textPlaceholder: "e.g. 1) 25 + 17 = ?",
    textSizes: ["Small", "Medium", "Large", "Extra large"],
    color: "Colour",
    textDeleteNote: "Delete all the text and press OK to remove this box",
    clearTitle: "Clear this page?",
    clearBody: "Every line, letter and inserted item on this page will be removed.",
    clearOk: "Clear page",
    deletePageTitle: (n) => `Delete page ${n}?`,
    deletePageOk: "Delete page",
    printTitle: "This page has answer covers. How should it print?",
    printOpen: "Print with answers shown",
    printHidden: "Print with answers hidden",
    move: "Drag to move",
    resize: "Drag to resize",
    remove: "Delete",
    editText: "Edit text",
    coverTap: "❓ Tap to reveal",
    coverRemove: "Remove cover",
    shadeDrag: "⇕ Drag down to reveal",
    shadeRemove: "Remove shade",
    inserted: "Inserted · the move/resize/delete buttons hide themselves; point at or tap an item to show them",
    textPlaced: "Text placed · drag ✥ to move, ◢ to change the width, ✎ to edit",
    imagePlaced: "Picture added · you can draw on it · drag ✥ to move, ◢ to resize",
    coverPlaced: "Drag ✥ over the answer · tap the cover to open or close it",
    shadePlaced: "Drag the purple bar down to reveal bit by bit",
    deleted: "Deleted",
    objDeleted: "Item deleted",
    faintOn: "Letters you place now are faint, for students to trace",
    faintOff: "Back to normal letters",
    fullscreenOn: "Full-screen board · press Esc or ✕ at the top right to leave",
    storageFull: "This device's storage is full. Remove pictures or pages you don't need, then try again.",
    imageFailed: "That picture could not be added. Please try another one.",
    exportFailed: "The picture could not be made. Please try again.",
    upgradeTitle: "Everything with Teacher Pro",
    upgradePages: "Free accounts can use 3 pages. Upgrade to Teacher Pro for unlimited pages.",
    upgradeTemplate: "This template is for Teacher Pro",
    upgradeExport: "Free accounts save and print with a kruaorry.com logo · Teacher Pro has none",
    upgradeCta: "See Teacher Pro",
    continueFree: "Continue with the logo",
    locked: "Pro",
    demoBanner: "Test mode (Preview only) · data stays on this device",
  },
};
