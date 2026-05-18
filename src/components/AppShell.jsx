"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const navItems = [
  ["/", "डॅशबोर्ड"],
  ["/person-profile", "व्यक्ती प्रोफाइल"],
  ["/milk-entry", "दूध पगार नोंद"],
  ["/khad-entry", "पशुखाद्य नोंद"],
  ["/udhaar-entry", "उधार नोंद"],
  ["/settlement", "हिशोब तयार करा"],
  ["/stock", "माल साठा"],
  ["/persons", "व्यक्ती व्यवस्थापन"],
  ["/owner", "मालक पॅनल"]
];

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!window.electronAPI || typeof window.electronAPI.onShortcut !== "function") return;
    window.electronAPI.onShortcut((route) => router.push(route));
  }, [router]);
  return (
    <div className="min-h-screen flex">
      <aside className="w-[220px] bg-farmGreen text-white p-4 flex flex-col">
        {typeof window !== "undefined" && !window.electronAPI && (
          <div style={{
            background: "#1B5E20",
            color: "white",
            padding: "8px 10px",
            fontSize: 11,
            textAlign: "center",
            lineHeight: 1.5,
            flexShrink: 0,
            marginBottom: 8,
            borderRadius: 6
          }}>
            <div style={{ fontWeight: 600 }}>वेब मोड — नोंदी save होतात</div>
          </div>
        )}
        <h1 className="font-semibold text-lg mb-5 leading-7">भगवानकृपा</h1>
        <nav className="space-y-1 flex-1">
          {navItems.map(([path, label]) => (
            <Link key={path} href={path} className={`block rounded-lg px-3 py-2 ${pathname === path ? "bg-accentGreen" : "hover:bg-[#2d7432]"}`}>
              {label}
            </Link>
          ))}
        </nav>
        <SidebarFooter />
      </aside>
      <main className="flex-1 bg-cream p-5">{children}</main>
    </div>
  );
}

function SidebarFooter() {
  return <p className="text-xs text-green-100">बॅकअप वेळ: ॲप चालू झाल्यावर दिसेल</p>;
}
