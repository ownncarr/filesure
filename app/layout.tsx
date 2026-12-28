import type { Metadata } from "next";
import { WorkspaceProvider } from "@/components/workspace";
import { SiteChrome } from "@/components/site-chrome";
import "./globals.css";
import "./workspace.css";
export const metadata: Metadata = {
  title: "Filesure · From records to stories",
  description:
    "Explore your JSON, compare raw and cleaned data, and trace every chart back to the evidence.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body data-direction="margin">
        <WorkspaceProvider>
          <SiteChrome>{children}</SiteChrome>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
