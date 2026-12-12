/*
 * ชุดพร้อมสอนรายหน่วย ป.3 หน่วยที่ 5 Birthday food (ครูอรรี่ 12 ธ.ค. 2569).
 * 13 คาบตามแผนการจัดการเรียนรู้ของครู (แผนการสอนอิง RISE 3 ภาคเรียนที่ 2).
 * Words and sentences only: no picture, dialogue or page from the publisher's book.
 * A picture is an emoji, or short text (ordinals, months) when no emoji fits.
 */

export const BIRTHDAY_KIT_PATH = "/teach/rise-p3-birthday-food";

/** [word, Thai meaning, picture] */
export type KitWord = readonly [string, string, string];
/** [minutes, title, detail] */
export type KitStep = readonly [number, string, string];

export interface KitLesson {
  title: string;
  method: string;
  sheet: string;
  words: readonly KitWord[];
  sentences: readonly string[];
  steps?: readonly KitStep[];
}

export const BIRTHDAY_KIT_LESSONS: readonly KitLesson[] = [
  { title: "Yummy food", method: "Pre-/While-/Post-Listening", sheet: "Yummy food",
    words: [["chicken", "ไก่", "🍗"], ["rice", "ข้าว", "🍚"], ["hot dogs", "ฮอตด็อก", "🌭"], ["soup", "ซุป", "🍲"], ["chocolate", "ช็อกโกแลต", "🍫"], ["chips", "มันฝรั่งทอด", "🍟"], ["sandwiches", "แซนด์วิช", "🥪"], ["ice cream", "ไอศกรีม", "🍨"]],
    sentences: ["A: Would you like some chicken?", "B: Yes, please. / No, thank you."],
    steps: [[10, "ทักทาย ชวนคุย", "ถามว่าชอบกินอะไร เปิดบัตรคำ 8 คำให้เด็กเดาจากภาพ"], [15, "ฟังและพูดตาม", "กดฟังเสียงบัตรคำทีละใบ เน้นเสียงท้ายคำ chips, hot dogs"], [15, "ฟังบทสนทนา", "แนะนำ Would you like some ...? ตอบ Yes, please. / No, thank you."], [10, "เล่นเกมทบทวน", "เกมฟังแล้วเลือกภาพ แบ่ง 2 ทีม"], [10, "สรุป + ใบงาน", "ทำใบงานที่ 5.1 แล้วเฉลยบนจอ"]] },
  { title: "Would you like some burgers?", method: "PPP Model", sheet: "Would you like some ...?",
    words: [["burgers", "แฮมเบอร์เกอร์", "🍔"], ["an egg", "ไข่ 1 ฟอง", "🥚"], ["meat", "เนื้อสัตว์", "🥩"], ["a pie", "พาย", "🥧"], ["salad", "สลัด", "🥗"], ["milk", "นม", "🥛"], ["a banana", "กล้วย 1 ผล", "🍌"], ["an apple", "แอปเปิล 1 ผล", "🍎"]],
    sentences: ["A: Would you like some burgers?", "B: Yes, please. / No, thank you.", "a banana · an apple · some soup"] },
  { title: "What would you like for breakfast?", method: "PPP Model", sheet: "My meals",
    words: [["breakfast", "อาหารเช้า", "🍳"], ["lunch", "อาหารกลางวัน", "🍱"], ["dinner", "อาหารเย็น", "🍽️"], ["would like", "ต้องการ", "🙋"]],
    sentences: ["A: What would you like for breakfast?", "B: I would like some rice, an egg and some milk."] },
  { title: "I'm the first!", method: "PPP Model", sheet: "Ordinal numbers",
    words: [["first", "ที่หนึ่ง", "1st"], ["second", "ที่สอง", "2nd"], ["third", "ที่สาม", "3rd"], ["fourth", "ที่สี่", "4th"], ["fifth", "ที่ห้า", "5th"], ["sixth", "ที่หก", "6th"], ["seventh", "ที่เจ็ด", "7th"], ["eighth", "ที่แปด", "8th"], ["ninth", "ที่เก้า", "9th"], ["tenth", "ที่สิบ", "10th"]],
    sentences: ["I'm the first person in line.", "Who's the third person in line?"] },
  { title: "When's your birthday?", method: "Pre-/While-/Post-Listening", sheet: "When's your birthday?",
    words: [["January", "มกราคม", "ม.ค."], ["February", "กุมภาพันธ์", "ก.พ."], ["March", "มีนาคม", "มี.ค."], ["April", "เมษายน", "เม.ย."], ["May", "พฤษภาคม", "พ.ค."], ["June", "มิถุนายน", "มิ.ย."], ["July", "กรกฎาคม", "ก.ค."], ["August", "สิงหาคม", "ส.ค."], ["September", "กันยายน", "ก.ย."], ["October", "ตุลาคม", "ต.ค."], ["November", "พฤศจิกายน", "พ.ย."], ["December", "ธันวาคม", "ธ.ค."]],
    sentences: ["A: When's your birthday?", "B: It's on the 3rd of August."] },
  { title: "When's May's birthday?", method: "PPP Model", sheet: "Birthday survey",
    words: [["birthday", "วันเกิด", "🎂"], ["calendar", "ปฏิทิน", "📅"], ["May's", "ของเมย์", "👧"]],
    sentences: ["A: When's May's birthday?", "B: It's on the 8th of February."] },
  { title: "Let's have a party!", method: "Pre-/While-/Post-Reading", sheet: "My birthday party",
    words: [["party", "งานเลี้ยง", "🎉"], ["cake", "เค้ก", "🍰"], ["years old", "อายุ ... ปี", "🎈"], ["for my birthday", "สำหรับวันเกิดของฉัน", "🎁"]],
    sentences: ["What food would you like for your birthday?", "I would like some cake, salad and chips.", "How old are you? I'm eight years old."] },
  { title: "Happy birthday!", method: "Pre-/While-/Post-Listening", sheet: "Party invitation",
    words: [["come to", "มาที่", "🚶"], ["party", "งานเลี้ยง", "🎉"], ["place", "สถานที่", "📍"], ["time", "เวลา", "⏰"], ["I'd love to.", "ฉันอยากไปมาก", "😊"], ["I hope you can come!", "หวังว่าเธอจะมาได้", "🤞"]],
    sentences: ["A: Would you like to come to my 9th birthday party?", "B: Yes, I'd love to. When is it?", "A: It's on Saturday. B: What time? A: At 2 o'clock."] },
  { title: "Personal information", method: "Pre-/While-/Post-Reading", sheet: "Personal information",
    words: [["full name", "ชื่อและนามสกุล", "📛"], ["age", "อายุ", "🔢"], ["birthday", "วันเกิด", "🎂"], ["address", "ที่อยู่", "🏠"], ["telephone number", "หมายเลขโทรศัพท์", "📞"], ["stranger", "คนแปลกหน้า", "🕶️"]],
    sentences: ["Full name: ... / Age: ... / Birthday: ...", "You can't share personal information with people that you do not know."] },
  { title: "Would you like some sandwiches?", method: "PPP Model · Review 1", sheet: "Unit 5 Review",
    words: [["chicken", "ไก่", "🍗"], ["rice", "ข้าว", "🍚"], ["hot dogs", "ฮอตด็อก", "🌭"], ["soup", "ซุป", "🍲"], ["first", "ที่หนึ่ง", "1st"], ["second", "ที่สอง", "2nd"], ["third", "ที่สาม", "3rd"], ["fourth", "ที่สี่", "4th"]],
    sentences: ["Would you like some ...? Yes, please. / No, thank you.", "When's Matt's birthday? It's on the 8th of June."] },
  { title: "Party plans", method: "PPP Model · Review 2", sheet: "My word book: Birthday food",
    words: [["invite", "เชิญ", "✉️"], ["party", "งานเลี้ยง", "🎉"], ["Saturday", "วันเสาร์", "ส."], ["Sunday", "วันอาทิตย์", "อา."]],
    sentences: ["Would you like to come to my birthday party?", "Yes, I'd love to. When is it? / What time? / Where?"] },
  { title: "Birthday invitation card (1)", method: "Task-Based Learning", sheet: "Plan your birthday party",
    words: [["invitation card", "บัตรเชิญ", "💌"], ["date", "วันที่", "📆"], ["day", "วัน", "☀️"], ["time", "เวลา", "⏰"], ["place", "สถานที่", "📍"], ["address", "ที่อยู่", "🏠"], ["food", "อาหาร", "🍽️"]],
    sentences: ["Would you like to sit here with us? Sure.", "We're going to Ben's house. Would you like to join? OK."] },
  { title: "Birthday invitation card (2)", method: "Task-Based Learning", sheet: "My birthday invitation card",
    words: [["Please come to my party.", "โปรดมางานเลี้ยงของฉัน", "💌"], ["I hope you can come!", "หวังว่าเธอจะมาได้", "🤞"]],
    sentences: ["This is my birthday invitation card.", "My party is on ... at ... It's at ...", "I hope you can come!"] },
];

/** Lesson steps when the plan has not been shortened by hand yet. */
export function genericSteps(index: number): readonly KitStep[] {
  const lesson = BIRTHDAY_KIT_LESSONS[index];
  return [
    [10, "ทบทวน + เปิดบัตรคำ", "ทวนคำจากคาบก่อน แล้วเปิดบัตรคำคาบนี้ให้ฟังเสียงและพูดตาม"],
    [10, "นำเสนอประโยค", "เปิดสไลด์ประโยคหลัก ครูพูด เด็กพูดตาม"],
    [15, "ฝึกเป็นคู่", "ผลัดกันถาม–ตอบตามประโยคในสไลด์"],
    [10, "เกมทบทวน", "เลือกเกมจากแท็บเกม แบ่ง 2 ทีม"],
    [15, "ใบงาน + สรุป", `ทำใบงานที่ 5.${index + 1} ${lesson.sheet} แล้วเฉลยบนจอ`],
  ];
}

/** Picture is short text (ordinals, months, days), not an emoji. */
export function isTextPicture(picture: string): boolean {
  return /[฀-๿0-9]/.test(picture);
}

export function uniqueWordCount(): number {
  return new Set(BIRTHDAY_KIT_LESSONS.flatMap((lesson) => lesson.words.map((word) => word[0]))).size;
}
