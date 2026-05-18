import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "भगवानकृपा - दूध व पशुखाद्य व्यवस्थापन",
  description: "ऑफलाइन डेअरी व्यवस्थापन ॲप"
};

export default function RootLayout({ children }) {
  return (
    <html lang="mr">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
