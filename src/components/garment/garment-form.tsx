"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { colorFamilyName } from "@/modules/garments/labels";
import {
  archiveGarmentAction, confirmGarmentAction, reanalyzeGarmentAction, setAvailabilityAction,
  setWearersAction, updateGarmentAction, type ActionResult,
} from "@/modules/garments/actions";
import {
  AVAILABILITIES, CATEGORIES, FITS, FORMALITY_LABELS, LENGTHS, OCCASIONS, PATTERNS, SEASONS, STYLES,
  SUBCATEGORIES, WARMTH_LABELS, type Category, type FieldSources,
} from "@/modules/garments/constants";

export type FormGarment = {
  id: string;
  category: string | null;
  subcategory: string | null;
  pattern: string | null;
  fit: string | null;
  length: string | null;
  formality: number | null;
  warmth: number | null;
  materialLabel: string | null;
  materialEstimate: string | null;
  brand: string | null;
  size: string | null;
  notes: string | null;
  favorite: boolean;
  availability: string;
  status: string;
  seasons: string[];
  occasions: string[];
  styles: string[];
  colors: { hex: string; name: string | null; family: string }[];
  fieldSources: FieldSources;
  confidence: Record<string, number> | null;
  wearerIds: string[];
  ownerId: string;
};

type Props = {
  garment: FormGarment;
  canEdit: boolean;
  canSetAvailability: boolean;
  actorId: string;
  other: { id: string; name: string } | null;
};

const LOW = 0.6;
// Correspondance champ → clé de confiance dans la sortie IA.
const CONFIDENCE_KEY: Record<string, string> = {
  category: "category", subcategory: "subcategory", pattern: "pattern", fit: "fit", formality: "formality",
  warmth: "warmth", seasons: "seasons", occasions: "occasions", styles: "styles", materialEstimate: "material",
};

const entries = (o: Record<string, string>): [string, string][] => Object.entries(o);
const selectCls = "h-11 w-full rounded-sm border border-stone bg-paper px-3 text-[15px] disabled:opacity-60";
const inputCls = "h-11 w-full rounded-sm border border-stone bg-paper px-3 text-[15px] disabled:opacity-60";

function Block({ label, badge, children }: { label: string; badge?: { text: string; strong: boolean } | null; children: React.ReactNode }) {
  return (
    <div>
      <p className="label mb-2 text-ink-muted">
        {label}
        {badge && <span className={cn("label ml-2 normal-case tracking-normal", badge.strong ? "text-olive-deep" : "text-ink-muted")}>{badge.text}</span>}
      </p>
      {children}
    </div>
  );
}

function Segmented({ labels, value, disabled, onPick }: { labels: readonly string[]; value: number | null; disabled: boolean; onPick: (n: number) => void }) {
  return (
    <div role="radiogroup" className="grid grid-cols-5 gap-1">
      {labels.map((l, i) => (
        <button
          key={l} type="button" role="radio" aria-checked={value === i + 1} disabled={disabled}
          onClick={() => onPick(i + 1)}
          className={cn("min-h-11 rounded-sm px-1 text-[12px] leading-tight transition-colors", value === i + 1 ? "bg-ink text-ivory" : "bg-stone-soft hover:bg-stone")}
        >{l}</button>
      ))}
    </div>
  );
}

export function GarmentForm({ garment, canEdit, canSetAvailability, actorId, other }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(garment);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const lastSaved = useRef(garment);

  /** Champs à confirmer : estimés par l'IA avec une confiance faible. */
  const needsCheck = (field: string) => {
    const key = CONFIDENCE_KEY[field];
    return v.fieldSources[field] === "ai" && key !== undefined && (v.confidence?.[key] ?? 1) < LOW;
  };
  const estimated = (field: string) => v.fieldSources[field] === "ai";
  const toCheckCount = Object.keys(CONFIDENCE_KEY).filter(needsCheck).length;
  const badge = (field: string) => (estimated(field) ? { text: needsCheck(field) ? "estimé · à confirmer" : "estimé", strong: needsCheck(field) } : null);

  function run(result: Promise<ActionResult>, after?: () => void) {
    start(async () => {
      const r = await result;
      if (!r.ok) {
        setError(r.error);
        setV(lastSaved.current);
        return;
      }
      setError(null);
      after?.();
      router.refresh();
    });
  }

  /** Enregistre un champ et le marque comme confirmé (source utilisateur). */
  function save(patch: Record<string, unknown>, fields: string[]) {
    const next = { ...v, ...patch, fieldSources: { ...v.fieldSources, ...Object.fromEntries(fields.map((f) => [f, "user" as const])) } } as FormGarment;
    setV(next);
    run(updateGarmentAction(garment.id, patch), () => { lastSaved.current = next; });
  }

  const subOptions = v.category && v.category in SUBCATEGORIES ? entries(SUBCATEGORIES[v.category as Category]) : [];

  const toggleIn = (field: "seasons" | "occasions" | "styles", value: string, max?: number) => {
    const has = v[field].includes(value);
    if (!has && max && v[field].length >= max) return;
    const next = has ? v[field].filter((x) => x !== value) : [...v[field], value];
    save({ [field]: next }, [field]);
  };

  const shared = other ? v.wearerIds.includes(other.id) : false;
  const isOwner = actorId === garment.ownerId;

  return (
    <div className="space-y-8">
      {garment.status === "to_review" && canEdit && (
        <div className="border-l-2 border-olive pl-4">
          <p className="display-m">À vérifier</p>
          <p className="mt-1 text-ink-muted">
            {toCheckCount > 0 ? `${toCheckCount} point${toCheckCount > 1 ? "s" : ""} à confirmer.` : "Tout semble cohérent."} Les valeurs marquées « estimé » viennent de l&apos;analyse automatique.
          </p>
        </div>
      )}
      {garment.status === "draft" && <p className="text-ink-muted">Analyse en cours… Tu peux déjà remplir la fiche à la main.</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}

      <div className="grid gap-6 sm:grid-cols-2">
        <Block label="Catégorie" badge={badge("category")}>
          <select aria-label="Catégorie" className={selectCls} disabled={!canEdit} value={v.category ?? ""} onChange={(e) => save({ category: e.target.value, subcategory: null }, ["category", "subcategory"])}>
            <option value="" disabled>Choisir</option>
            {entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Block>
        <Block label="Type" badge={badge("subcategory")}>
          <select aria-label="Type" className={selectCls} disabled={!canEdit || subOptions.length === 0} value={v.subcategory ?? ""} onChange={(e) => save({ subcategory: e.target.value || null }, ["subcategory"])}>
            <option value="">—</option>
            {subOptions.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Block>
        <Block label="Motif" badge={badge("pattern")}>
          <select aria-label="Motif" className={selectCls} disabled={!canEdit} value={v.pattern ?? ""} onChange={(e) => save({ pattern: e.target.value || null }, ["pattern"])}>
            <option value="">—</option>
            {entries(PATTERNS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Block>
        <Block label="Coupe" badge={badge("fit")}>
          <select aria-label="Coupe" className={selectCls} disabled={!canEdit} value={v.fit ?? ""} onChange={(e) => save({ fit: e.target.value || null }, ["fit"])}>
            <option value="">—</option>
            {entries(FITS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Block>
        <Block label="Longueur" badge={badge("length")}>
          <select aria-label="Longueur" className={selectCls} disabled={!canEdit} value={v.length ?? ""} onChange={(e) => save({ length: e.target.value || null }, ["length"])}>
            <option value="">—</option>
            {entries(LENGTHS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Block>
      </div>

      <Block label="Couleurs">
        <ul className="flex flex-wrap items-center gap-3">
          {v.colors.map((c, i) => (
            <li key={i} className="flex items-center gap-2 rounded-full bg-stone-soft py-1 pl-1 pr-3">
              <label className="relative h-8 w-8 overflow-hidden rounded-full border border-stone" style={{ background: c.hex }}>
                <input
                  type="color" value={c.hex} disabled={!canEdit} aria-label={`Couleur ${i + 1}`}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  onChange={(e) => setV({ ...v, colors: v.colors.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)) })}
                  onBlur={() => save({ colors: v.colors.map((x) => ({ hex: x.hex, name: x.name })) }, ["colors"])}
                />
              </label>
              <span className="text-[14px]">{colorFamilyName(c.family) ?? c.family}</span>
              {canEdit && v.colors.length > 1 && (
                <button aria-label="Retirer la couleur" onClick={() => save({ colors: v.colors.filter((_, j) => j !== i).map((x) => ({ hex: x.hex, name: x.name })) }, ["colors"])}>
                  <X size={14} strokeWidth={1.5} />
                </button>
              )}
            </li>
          ))}
          {canEdit && v.colors.length < 3 && (
            <li>
              <button className="label inline-flex h-10 items-center gap-1 text-olive-deep underline underline-offset-4" onClick={() => save({ colors: [...v.colors.map((x) => ({ hex: x.hex, name: x.name })), { hex: "#B7AA98", name: null }] }, ["colors"])}>
                <Plus size={14} strokeWidth={1.5} />Ajouter
              </button>
            </li>
          )}
        </ul>
        <p className="mt-2 text-[13px] text-ink-muted">
          {estimated("colors") || v.fieldSources.colors === "computed" ? "Mesurées sur la photo, à ajuster si l'éclairage les fausse." : "Choisies par toi."}
        </p>
      </Block>

      <Block label="Formalité" badge={badge("formality")}><Segmented labels={FORMALITY_LABELS} value={v.formality} disabled={!canEdit} onPick={(n) => save({ formality: n }, ["formality"])} /></Block>
      <Block label="Chaleur" badge={badge("warmth")}><Segmented labels={WARMTH_LABELS} value={v.warmth} disabled={!canEdit} onPick={(n) => save({ warmth: n }, ["warmth"])} /></Block>

      <Block label="Saisons" badge={badge("seasons")}>
        <div className="flex flex-wrap gap-2">{entries(SEASONS).map(([k, l]) => <Chip key={k} selected={v.seasons.includes(k)} disabled={!canEdit} onClick={() => toggleIn("seasons", k)}>{l}</Chip>)}</div>
      </Block>
      <Block label="Occasions" badge={badge("occasions")}>
        <div className="flex flex-wrap gap-2">{entries(OCCASIONS).map(([k, l]) => <Chip key={k} selected={v.occasions.includes(k)} disabled={!canEdit} onClick={() => toggleIn("occasions", k)}>{l}</Chip>)}</div>
      </Block>
      <Block label="Styles (3 maximum)" badge={badge("styles")}>
        <div className="flex flex-wrap gap-2">{entries(STYLES).map(([k, l]) => <Chip key={k} selected={v.styles.includes(k)} disabled={!canEdit} onClick={() => toggleIn("styles", k, 3)}>{l}</Chip>)}</div>
      </Block>

      <Block label="Matière">
        {v.materialEstimate && !v.materialLabel && (
          <p className="mb-2 text-[14px] text-ink-muted">Matière estimée : {v.materialEstimate.replace(/\?*$/, "")} ? <span className="block text-[13px]">Impossible à confirmer sur une photo : vérifie l&apos;étiquette.</span></p>
        )}
        <input aria-label="Composition (étiquette)" className={inputCls} disabled={!canEdit} placeholder="Composition (étiquette)" defaultValue={v.materialLabel ?? ""} maxLength={80}
          onBlur={(e) => e.target.value !== (v.materialLabel ?? "") && save({ materialLabel: e.target.value || null }, [])} />
      </Block>

      <div className="grid gap-6 sm:grid-cols-3">
        <Block label="Marque"><input aria-label="Marque" className={inputCls} disabled={!canEdit} defaultValue={v.brand ?? ""} maxLength={60} onBlur={(e) => e.target.value !== (v.brand ?? "") && save({ brand: e.target.value || null }, [])} /></Block>
        <Block label="Taille"><input aria-label="Taille" className={inputCls} disabled={!canEdit} defaultValue={v.size ?? ""} maxLength={20} onBlur={(e) => e.target.value !== (v.size ?? "") && save({ size: e.target.value || null }, [])} /></Block>
      </div>
      <Block label="Notes">
        <textarea aria-label="Notes" className={cn(inputCls, "h-24 py-2")} disabled={!canEdit} defaultValue={v.notes ?? ""} maxLength={500} onBlur={(e) => e.target.value !== (v.notes ?? "") && save({ notes: e.target.value || null }, [])} />
      </Block>

      {canSetAvailability && (
        <Block label="Disponibilité">
          <div className="flex flex-wrap gap-2">
            {entries(AVAILABILITIES).filter(([k]) => k !== "archived").map(([k, l]) => (
              <Chip key={k} selected={v.availability === k} onClick={() => { setV({ ...v, availability: k }); run(setAvailabilityAction(garment.id, k)); }}>{l}</Chip>
            ))}
          </div>
        </Block>
      )}

      {isOwner && other && (
        <Block label="Partage">
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-5 w-5 accent-[#5f6257]" checked={shared}
              onChange={(e) => {
                const ids = e.target.checked ? [...new Set([...v.wearerIds, other.id])] : v.wearerIds.filter((id) => id !== other.id);
                setV({ ...v, wearerIds: ids });
                run(setWearersAction(garment.id, ids));
              }} />
            <span>{other.name} peut porter cette pièce</span>
          </label>
        </Block>
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-4 border-t border-stone pt-6">
          {garment.status === "to_review" && (
            <Button disabled={pending} onClick={() => run(confirmGarmentAction(garment.id), () => toast.show({ message: "Pièce confirmée." }))}>Tout est correct</Button>
          )}
          <Button variant="quiet" onClick={() => { setV({ ...v, favorite: !v.favorite }); save({ favorite: !v.favorite }, []); }} aria-pressed={v.favorite}>
            <Heart size={18} strokeWidth={1.25} fill={v.favorite ? "currentColor" : "none"} />Favori
          </Button>
          <Button variant="link" onClick={() => run(reanalyzeGarmentAction(garment.id), () => toast.show({ message: "Analyse relancée. Les valeurs confirmées sont conservées." }))}>Relancer l&apos;analyse</Button>
          <Button variant="link" className="text-danger" onClick={() => { if (confirm("Archiver cette pièce ?")) void archiveGarmentAction(garment.id); }}>Archiver</Button>
        </div>
      )}
    </div>
  );
}
