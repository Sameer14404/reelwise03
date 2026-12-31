/** Decorative Material Symbol. The name must be in public/fonts/material-symbols-landing.woff2. */
export function Icon({ name, className = 'text-lg' }: { name: string; className?: string }) {
  return (
    <span className={`material-symbols-outlined ${className}`} aria-hidden="true">
      {name}
    </span>
  );
}
