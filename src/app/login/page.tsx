import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { selectProfileAction } from "@/modules/auth/actions";
import { listProfiles } from "@/modules/users/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connexion" };

export default async function LoginPage() {
  if (await getActor()) redirect("/");
  const profiles = await listProfiles(db());

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-5 py-16 text-center">
      <p className="display-m">Stylist</p>
      <h1 className="display-l mt-16">Qui es-tu ?</h1>
      {profiles.length === 0 ? (
        <p className="mt-8 max-w-sm text-ink-muted">
          Aucun profil pour l&apos;instant. Crée-les avec <code>npm run user:create &lt;prénom&gt;</code>.
        </p>
      ) : (
        <ul className="mt-14 flex flex-wrap justify-center gap-12">
          {profiles.map((p) => (
            <li key={p.id}>
              <form action={selectProfileAction}>
                <input type="hidden" name="userId" value={p.id} />
                <button type="submit" className="group flex flex-col items-center gap-4">
                  <span className="display-l flex h-28 w-28 items-center justify-center rounded-full bg-stone-soft transition-colors duration-150 group-hover:bg-stone">
                    {p.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="label">{p.name}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
