import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:"ZENIT — Votre présence numérique, un seul espace",description:"Planifiez vos contenus, suivez vos performances et organisez vos réseaux sociaux depuis un seul espace.",metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||"https://zenit.onrender.com")};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="fr"><body>{children}</body></html>;}