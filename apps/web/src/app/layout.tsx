import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { StoreHydrator } from "@/store/StoreHydrator";

const pretendard = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  display: "swap",
});

export const metadata: Metadata = {
  title: "출발 도우미 램프",
  description: "램프 동작 설정 마법사",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pretendard.variable} h-full antialiased`}>
      <body className="min-h-full">
        <StoreHydrator />
        {children}
      </body>
    </html>
  );
}
