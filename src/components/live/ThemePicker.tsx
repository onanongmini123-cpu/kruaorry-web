"use client";

import { LIVE_THEME_IDS, LIVE_THEMES, themeStyle, type LiveThemeId } from "@/lib/liveQuizThemes";
import type { LiveLang } from "@/lib/liveQuizText";
import "./themes.css";

/** Row of theme swatches; the choice applies to every way to play and to the students' phones. */
export function ThemePicker({ value, onChange, lang, label }: { value: LiveThemeId; onChange: (theme: LiveThemeId) => void; lang: LiveLang; label: string }) {
  return (
    <div className="kru-themepick" role="radiogroup" aria-label={label}>
      {LIVE_THEME_IDS.map((id) => {
        const theme = LIVE_THEMES[id];
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            className="kru-themepick__item"
            style={themeStyle(theme)}
            onClick={() => onChange(id)}
          >
            <span className="kru-themepick__scene" data-dark={theme.dark ? "true" : "false"}>
              <span className="kru-themepick__emoji" aria-hidden="true">{theme.emoji}</span>
              <span className="kru-themepick__dots" aria-hidden="true">
                {theme.answers.map((palette) => <i key={palette.color} style={{ background: palette.color }} />)}
              </span>
            </span>
            <span className="kru-themepick__name">{theme.name[lang]}</span>
          </button>
        );
      })}
    </div>
  );
}
