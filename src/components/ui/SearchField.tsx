"use client";

import React from "react";
import { Search, X } from "lucide-react";

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  /** The clear button's name (English pages pass their own). */
  clearLabel?: string;
}

export function SearchField({ value, onChange, placeholder, className = "", style, ariaLabel, clearLabel = "ล้างคำค้นหา" }: SearchFieldProps) {
  return (
    <div className={`kru-field__control kru-field--has-icon ${className}`} style={{ position: "relative", ...style }}>
      <span className="kru-field__icon">
        <Search size={18} strokeWidth={1.75} />
      </span>
      <input
        type="search"
        aria-label={ariaLabel}
        className="kru-input"
        style={{ minHeight: 48, paddingRight: value ? 48 : undefined }}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => onChange("")}
          style={{ position: "absolute", right: 2, width: 44, height: 44, display: "grid", placeItems: "center", border: "none", background: "transparent", color: "var(--text-faint)", cursor: "pointer", padding: 0 }}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
