import SiteDocument, { siteMetadata, siteViewport } from "../site-document";
import StorefrontClarity from "@/components/store/StorefrontClarity";
import StorefrontGoogleTag from "@/components/store/StorefrontGoogleTag";
import MetaConsent from "@/components/store/MetaConsent";
import { getMetaConsent } from "@/lib/meta-consent";
import { META_PIXEL_ID } from "@/lib/meta-purchases";

export const metadata = siteMetadata;
export const viewport = siteViewport;

// Separate root layouts force document navigation between tracked and untracked pages.
export default async function StorefrontLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID?.trim();
  const { choice } = await getMetaConsent();

  return (
    <SiteDocument>
      {children}
      {projectId && <StorefrontClarity projectId={projectId} />}
      <StorefrontGoogleTag />
      <MetaConsent initial={choice} pixelId={META_PIXEL_ID} />
    </SiteDocument>
  );
}
