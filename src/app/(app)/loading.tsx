/** Silhouettes de chargement : la forme d'une planche, sans spinner. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Chargement" className="animate-pulse">
      <div className="mb-3 h-3 w-40 rounded-sm bg-stone-soft" />
      <div className="mb-10 h-14 w-3/4 max-w-xl rounded-sm bg-stone-soft" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.5fr_1fr_1fr] md:gap-5">
        <div className="col-span-2 aspect-[4/5] rounded-sm bg-stone-soft md:col-span-1 md:row-span-2" />
        {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[4/5] rounded-sm bg-stone-soft" />)}
      </div>
    </div>
  );
}
