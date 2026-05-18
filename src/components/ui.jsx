"use client";
import { useState } from "react";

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
