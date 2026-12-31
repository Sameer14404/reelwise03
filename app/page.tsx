import { Benefits, Features, HowItWorks, Testimonials } from '@/components/landing/content-sections';
import { FinalCta } from '@/components/landing/final-cta';
import { Footer } from '@/components/landing/footer';
import { Hero } from '@/components/landing/hero';
import { ReelGallery, Templates } from '@/components/landing/galleries';
import { ProductPreview } from '@/components/landing/product-preview';

export default function LandingPage() {
  return (
    <div id="top" className="relative flex min-h-screen flex-col bg-surface font-body text-on-surface antialiased">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[url('/images/landing/paper_grain.jpg')] bg-[length:420px_420px] bg-repeat opacity-25 mix-blend-multiply"
      />
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-section-lg px-page-margin pb-section-lg pt-gutter-lg max-sm:gap-section-md max-sm:px-gutter-md max-sm:pb-section-md max-sm:pt-gutter-md">
        <Hero />
        <ProductPreview />
        <Features />
        <ReelGallery />
        <Templates />
        <Benefits />
        <HowItWorks />
        <Testimonials />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
