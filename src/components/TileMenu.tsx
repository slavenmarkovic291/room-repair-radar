import { Link, useParams } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';

type Tile = { value: string; label: string; icon: LucideIcon };

function MenuLink({ search, children, className }: { search: { module?: string; supply?: string }; children: ReactNode; className: string }) {
  const { dept } = useParams({ strict: false });
  return dept ? <Link to="/$dept" params={{ dept }} search={search} className={className}>{children}</Link>
    : <Link to="/admin" search={search} className={className}>{children}</Link>;
}

export function TileMenu({ title, tiles, module }: { title: string; tiles: readonly Tile[]; module?: string }) {
  return <section className="space-y-5 py-5">
    <h1 className="font-display text-2xl font-bold">{title}</h1>
    <nav aria-label={title} className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {tiles.map(({ value, label, icon: Icon }) => <MenuLink key={value}
        search={module ? { module, supply: value } : { module: value }}
        className="flex min-h-36 min-w-0 flex-col items-center justify-center gap-4 rounded-2xl border border-action/20 bg-card px-3 py-6 text-center shadow-sm transition-colors hover:border-action hover:bg-action/5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-action active:bg-action/10 sm:min-h-44">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-action/10 text-action"><Icon aria-hidden="true" className="size-7" /></span>
        <span className="text-base font-semibold leading-snug">{label}</span>
      </MenuLink>)}
    </nav>
  </section>;
}

export function MenuBack({ supply = false }: { supply?: boolean }) {
  return <MenuLink search={supply ? { module: 'supply' } : {}} className={`${buttonVariants({ variant: 'neutral' })} min-h-12 px-4`}>
    <ArrowLeft aria-hidden="true" />{supply ? 'Back to Supply' : 'Back to menu'}
  </MenuLink>;
}