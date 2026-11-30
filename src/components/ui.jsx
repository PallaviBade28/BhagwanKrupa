"use client";
import { useEffect, useState } from "react";
import { displayToIso, isoToDisplay } from "@/lib/format";

export function Toast({ message }) {
  if (!message) return null;
  return <div className="fixed right-4 top-4 bg-farmGreen text-white px-4 py-2 rounded-lg shadow-card z-50">✓ {message}</div>;
}

export function useToast() {
  const [message, setMessage] = useState("");
  const show = (text = "यशस्वीरित्या जतन केले") => {
    setMessage(text);
    setTimeout(() => setMessage(""), 2000);
  };
  return { message, show };
}

/** Date field: user sees DD-MM-YYYY, parent state stays YYYY-MM-DD */
export function DateInput({ value, onChange, className, placeholder = "DD-MM-YYYY" }) {
  const [text, setText] = useState(() => isoToDisplay(value));

  useEffect(() => {
    setText(isoToDisplay(value));
  }, [value]);

  return (
    <input
      className={className || "input"}
      type="text"
      inputMode="numeric"
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const iso = displayToIso(text);
        if (iso) {
          onChange(iso);
          setText(isoToDisplay(iso));
        } else if (!text.trim()) {
          onChange("");
          setText("");
        } else {
          setText(isoToDisplay(value));
        }
      }}
    />
  );
}
