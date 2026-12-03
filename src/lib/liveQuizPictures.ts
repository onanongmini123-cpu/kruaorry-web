import type { LiveLang } from "@/lib/liveQuizText";

/**
 * Picture library for questions: everyday emoji grouped the way primary teachers look for
 * them. Emoji render on every phone without uploads, storage or copyright worries.
 */
export interface PictureGroup {
  id: string;
  name: Record<LiveLang, string>;
  pictures: readonly string[];
}

export const PICTURE_GROUPS: readonly PictureGroup[] = Object.freeze([
  {
    id: "animals",
    name: { th: "สัตว์", en: "Animals" },
    pictures: ["🐶", "🐱", "🐭", "🐰", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🦆", "🦉", "🐴", "🦄", "🐝", "🦋", "🐌", "🐞", "🐢", "🐍", "🐙", "🐟", "🐬", "🐳", "🦈", "🐊", "🐘", "🦒", "🦓", "🐪", "🐑", "🐐", "🦀", "🐜"],
  },
  {
    id: "food",
    name: { th: "ผลไม้ อาหาร", en: "Fruit & food" },
    pictures: ["🍎", "🍌", "🍇", "🍉", "🍓", "🍊", "🍋", "🍍", "🥭", "🥥", "🍒", "🍑", "🥕", "🌽", "🥦", "🍅", "🥔", "🍚", "🍞", "🥚", "🥛", "🧀", "🍗", "🍔", "🍕", "🍜", "🍦", "🍰", "🍪", "🍫", "🍬", "🧃", "☕", "💧"],
  },
  {
    id: "school",
    name: { th: "โรงเรียน ของใช้", en: "School & things" },
    pictures: ["📚", "📖", "✏️", "🖍️", "📏", "✂️", "🎒", "🖊️", "📝", "🧮", "💻", "📱", "⏰", "🔑", "🎁", "🧸", "⚽", "🏀", "🎈", "🪁", "🎨", "🎵", "🥁", "🎸", "🪑", "🛏️", "🚪", "💡", "☂️", "👓", "👕", "👖", "👗", "👟", "🧢", "🧦"],
  },
  {
    id: "places",
    name: { th: "สถานที่ ยานพาหนะ", en: "Places & transport" },
    pictures: ["🏠", "🏫", "🏥", "🏪", "🏦", "🏛️", "🏰", "🏞️", "🏖️", "🌳", "🚗", "🚌", "🚲", "🚂", "✈️", "🚀", "🚢", "🚑", "🚒", "🚓", "🛵", "🚜", "🚦", "🗺️"],
  },
  {
    id: "nature",
    name: { th: "ธรรมชาติ อากาศ", en: "Nature & weather" },
    pictures: ["☀️", "🌙", "⭐", "☁️", "🌧️", "⛈️", "❄️", "🌈", "🔥", "🌊", "🌸", "🌻", "🌵", "🍀", "🍂", "🌍", "⛰️", "🌋"],
  },
  {
    id: "people",
    name: { th: "คน ร่างกาย อารมณ์", en: "People, body & feelings" },
    pictures: ["👦", "👧", "👨", "👩", "👴", "👵", "👶", "🧑‍🏫", "🧑‍⚕️", "🧑‍🌾", "🧑‍🍳", "👮", "🧑‍🚒", "👁️", "👂", "👃", "👄", "✋", "🦶", "🦷", "❤️", "😀", "😢", "😡", "😴", "🤒", "🤔", "😱"],
  },
  {
    id: "actions",
    name: { th: "กิจกรรม การกระทำ", en: "Actions & sport" },
    pictures: ["🏃", "🚶", "🏊", "🚴", "🧗", "🤸", "💃", "🛌", "🍽️", "✍️", "🎤", "👏", "👋", "🙏", "🤝", "🧘", "⚽", "🏸"],
  },
  {
    id: "math",
    name: { th: "คณิต สัญลักษณ์", en: "Maths & symbols" },
    pictures: ["➕", "➖", "✖️", "➗", "🟥", "🟦", "🟨", "🟩", "🔺", "🔵", "⭕", "💯", "💰", "⏱️", "📅", "📐", "✅", "❌", "❓", "⚠️"],
  },
]);

export const ALL_PICTURES: readonly string[] = Object.freeze([...new Set(PICTURE_GROUPS.flatMap((group) => group.pictures))]);
