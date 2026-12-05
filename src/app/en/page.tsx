import { redirect } from "next/navigation";

/** kruaorry.com/en: the English part of the site is the game library for now (ครูเลือก 5 ธ.ค.). */
export default function EnglishHome() {
  redirect("/en/games");
}
