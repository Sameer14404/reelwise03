const LINKS = [
  { label: 'Create', href: '#product-preview' },
  { label: 'Templates', href: '#made-with-reelwise' },
  { label: 'Pricing', href: '#how-it-works' },
  // These two pages do not exist yet.
  { label: 'Privacy', href: '#privacy' },
  { label: 'Terms', href: '#terms' },
];

export function Footer() {
  return (
    <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-gutter-md border-t border-outline px-page-margin py-gutter-xl max-sm:px-gutter-md sm:flex-row">
      <div className="flex items-center gap-gutter-md">
        <span className="font-display text-label-lg text-on-surface">Reelwise</span>
        <span className="font-body text-body-md text-text-secondary">© 2026 Reelwise</span>
      </div>
      <nav aria-label="Footer" className="flex items-center gap-gutter-lg max-sm:flex-wrap max-sm:justify-center max-sm:gap-x-5 max-sm:gap-y-gutter-sm">
        {LINKS.map(({ label, href }) => (
          <a
            key={label}
            href={href}
            className="font-label text-label-md text-text-secondary transition-colors duration-state-change hover:text-on-surface"
          >
            {label}
          </a>
        ))}
      </nav>
    </footer>
  );
}
