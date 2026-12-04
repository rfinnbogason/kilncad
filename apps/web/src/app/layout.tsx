import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";
import "./dashboard.css";
import "./historyView.css";
import "./notes.css";
import "./claudeChat.css";
import "./tape.css";
import "./myShapes.css";
import "./shapeLibrary.css";
import "./attachments.css";
import "./viewCube.css";
import "./secondView.css";
import "./viewScrollbars.css";
import "./shortcuts.css";
import "./ribbonButtons.css";
import "./sketchImage.css";
import "./sketchLock.css";
import "./dashboardSelect.css";
import "./focusMode.css";
import "./fileBackups.css";
// Kiln Studio's own look over the inherited stylesheets: load it last.
import "./kilnStudio.css";
import "./kilnPanels.css";
import { DiagnoseStrip } from "@/components/DiagnoseStrip";
import { HtmlSettingsRestore } from "@/components/HtmlSettingsRestore";
import { NewVersionNotice } from "@/components/NewVersionNotice";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { DOM_MUTATION_GUARD_SCRIPT } from "@/lib/domMutationGuard";
import { EDITOR_PROFILE_ELEMENT_ID, parseEditorProfile } from "@/lib/editorProfile";
import { LANGUAGE_BOOT_SCRIPT } from "@/lib/i18n";
import { KILN_BUY_URL, KILN_SITE_URL, KILN_SOURCE_URL } from "@/lib/kilnSite";
import { LANGUAGES } from "@/lib/languages";
import { SHAPE_COLORS_BOOT_SCRIPT } from "@/lib/shapeColors";
import { SIMPLE_MODE_BOOT_SCRIPT } from "@/lib/simpleMode";
import { TOOLBAR_SIZE_BOOT_SCRIPT } from "@/lib/toolbarSize";
import { VIEW_CUBE_POSITION_BOOT_SCRIPT } from "@/lib/viewCubePosition";

// Kiln's type, served by Kiln itself (fetched at build time), so the desktop package needs no internet for it.
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-kiln-ui", display: "swap" });
const sora = Sora({ subsets: ["latin", "latin-ext"], weight: ["600", "700", "800"], variable: "--font-kiln-display", display: "swap" });

const NAME = "Kiln";
const TITLE = "Kiln - AI design for 3D printing";
const DESCRIPTION = "Design 3D-printable parts by describing them to the AI or building them by hand: fillets, chamfers, hollowing and threads. Export to STL, 3MF and STEP.";

// Tells search engines what Kiln is: a paid desktop application, not an
// article about one. The price matches docs/product/pricing-and-licensing.md.
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: NAME,
  url: `${KILN_SITE_URL}/`,
  description: DESCRIPTION,
  applicationCategory: "DesignApplication",
  operatingSystem: "Windows",
  inLanguage: [...LANGUAGES],
  offers: { "@type": "Offer", price: "15.99", priceCurrency: "USD", url: KILN_BUY_URL },
  image: `${KILN_SITE_URL}/assets/kiln/kiln-social.png`,
  sameAs: [KILN_SOURCE_URL],
};
const SOCIAL_CARD = "/assets/kiln/kiln-social.png";

// Chrome and Edge announce "this can be installed" once, often before React is
// running. The event is kept for the start page's install button
// (InstallAppHint); preventDefault only stops the small bar on phones.
const INSTALL_PROMPT_SCRIPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__kilnInstallPrompt=e;window.dispatchEvent(new Event("kiln-install-prompt"))});window.addEventListener("appinstalled",function(){window.__kilnInstallPrompt=null;window.dispatchEvent(new Event("kiln-install-prompt"))});`;

export const metadata: Metadata = {
  // Damit die Bilder fuer Linkvorschauen als volle Adresse im Kopf stehen -
  // relative Angaben liest kein Forum und kein Messenger aus.
  metadataBase: new URL(KILN_SITE_URL),
  alternates: { canonical: "/" },
  title: TITLE,
  description: DESCRIPTION,
  applicationName: NAME,
  manifest: "/manifest.webmanifest",
  icons: {
    // Das SVG ist das eigentliche Symbol; die .ico steht daneben fuer alles,
    // was stur /favicon.ico abholt, statt in den Kopf zu sehen.
    icon: [
      { url: "/assets/kiln/kiln-logo.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    // iOS nimmt hier ausschliesslich PNG. Stand da ein SVG, legte
    // "Zum Home-Bildschirm" einen Schnappschuss der Seite ab statt des Symbols.
    apple: { url: "/assets/kiln/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
  openGraph: {
    type: "website",
    siteName: NAME,
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    locale: "en",
    images: [{ url: SOCIAL_CARD, width: 1280, height: 640, type: "image/png", alt: TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [SOCIAL_CARD],
  },
};

export const viewport: Viewport = {
  // Colours the browser's bar and, when Kiln runs as an app, its title bar:
  // Kiln Studio's light and dark surfaces.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1015" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const editorProfile = parseEditorProfile(process.env.KILN_EDITOR_PROFILE ?? "");
  return (
    // Translate tools add classes such as translated-ltr to <html>; that must not end in a hydration error (#191).
    // The browser may translate into a language Kiln does not speak (#681); the page's language is set first
    // thing, so it does not translate a language into itself, and names people gave stay out of it (translate="no").
    <html lang="en" className={`${inter.variable} ${sora.variable}`} data-theme="dark" style={{ colorScheme: "dark" }} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_BOOT_SCRIPT }} />
        {/* Before any of React's scripts: a page rearranged by Translate must not crash it (#186). */}
        <script dangerouslySetInnerHTML={{ __html: DOM_MUTATION_GUARD_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: TOOLBAR_SIZE_BOOT_SCRIPT }} />
        {editorProfile ? (
          <script
            id={EDITOR_PROFILE_ELEMENT_ID}
            type="application/json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(editorProfile).replace(/</g, "\\u003c") }}
          />
        ) : null}
        <script dangerouslySetInnerHTML={{ __html: SIMPLE_MODE_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SHAPE_COLORS_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: VIEW_CUBE_POSITION_BOOT_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: INSTALL_PROMPT_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }} />
        <HtmlSettingsRestore />
        {children}
        <ServiceWorkerRegistration />
        <DiagnoseStrip />
        <NewVersionNotice />
      </body>
    </html>
  );
}
