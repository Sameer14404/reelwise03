/** Stands in for a screen that has not been built yet. Delete once every route is real. */
export function PlaceholderScreen({ title, purpose }: { title: string; purpose: string }) {
  return (
    <section className="placeholder">
      <h1>{title}</h1>
      <p>{purpose}</p>
      <p>Not built yet.</p>
    </section>
  );
}
