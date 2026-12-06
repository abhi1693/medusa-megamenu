import type { MedusaContainer } from "@medusajs/framework/types";
import { nativeGroups, groupProducts } from "./catalog";
import type { MenuInput, Target, Tile } from "./validation";
export type NativeTarget = Target & { handle: string; label: string };
export type ProductCard = {
  id: string;
  title: string;
  handle: string;
  thumbnail: string | null;
};
export type StoreSection = {
  key: string;
  label: string;
  view_all: NativeTarget;
  products: ProductCard[];
  tile: Tile | null;
};
export type StoreMenu = {
  handle: string;
  title: string;
  shop_all: NativeTarget | null;
  sections: StoreSection[];
};
async function publicTargets(scope: MedusaContainer, targets: Target[]) {
  const resolved = new Map<string, NativeTarget>();
  await Promise.all(
    (["category", "collection"] as const).map(async (type) => {
      const ids = [
        ...new Set(targets.filter((t) => t.type === type).map((t) => t.id)),
      ];
      for (const group of await nativeGroups(scope, type, ids, true)) {
        resolved.set(type + ":" + group.id, {
          type,
          id: group.id,
          handle: group.handle,
          label: group.name ?? group.title,
        });
      }
    }),
  );
  return (target: Target) =>
    resolved.get(target.type + ":" + target.id) ?? null;
}
export async function resolveMenu(
  scope: MedusaContainer,
  menu: MenuInput,
  channels: string[],
): Promise<StoreMenu> {
  const sections: StoreSection[] = [];
  const enabled = menu.sections.filter((section) => section.enabled);
  const targets = enabled.map((section) => section.target);
  if (menu.shop_all) targets.push(menu.shop_all);
  const resolveTarget = await publicTargets(scope, targets);
  for (const s of enabled) {
    const target = resolveTarget(s.target);
    if (!target) continue;
    const eligible = await groupProducts(
      scope,
      s.target,
      s.featured_product_ids,
      channels,
    );
    const byId = new Map(eligible.map((p: any) => [p.id, p]));
    const products = s.featured_product_ids
      .flatMap((id) => {
        const p: any = byId.get(id);
        return p
          ? [
              {
                id: p.id,
                title: p.title,
                handle: p.handle,
                thumbnail: p.thumbnail ?? null,
              },
            ]
          : [];
      })
      .slice(0, s.display_limit);
    sections.push({
      key: s.key,
      label: s.label,
      view_all: target,
      products,
      tile: s.tile?.enabled ? s.tile : null,
    });
  }
  return {
    handle: menu.handle,
    title: menu.title,
    shop_all: menu.shop_all ? resolveTarget(menu.shop_all) : null,
    sections,
  };
}
