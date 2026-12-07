import type { ModuleKey } from '../types.ts';

export interface ModuleDef {
  key: ModuleKey;
  title: string;
  icon: string;
  desc: string;
  /** emërtimi në meny */
  navItem: string;
  /** njëjës: Fustan */
  itemOne: string;
  /** shumës: Fustane */
  itemMany: string;
  clientLabel: string;
}

export const MODULES: ModuleDef[] = [
  { key: 'veshje_femrash', title: 'Veshje femrash me qira', icon: '👗', desc: 'Fustane, fustane nusesh dhe mbrëmjeje: masa, ngjyra, prova dhe kthim.', navItem: 'Fustanet', itemOne: 'Fustan', itemMany: 'Fustane', clientLabel: 'Klientja' },
  { key: 'kostume_meshkuj', title: 'Kostume për meshkuj', icon: '🤵', desc: 'Kostume, smoking dhe veshje ceremonie me masa dhe aksesorë.', navItem: 'Kostumet', itemOne: 'Kostum', itemMany: 'Kostume', clientLabel: 'Klienti' },
  { key: 'kepuce', title: 'Këpucë me qira', icon: '👠', desc: 'Këpucë eventesh me numër, ngjyrë dhe disponueshmëri sipas datave.', navItem: 'Këpucët', itemOne: 'Këpucë', itemMany: 'Këpucë', clientLabel: 'Klienti' },
  { key: 'canta', title: 'Çanta & aksesorë', icon: '👜', desc: 'Çanta, bizhuteri dhe aksesorë për evente.', navItem: 'Çantat', itemOne: 'Çantë', itemMany: 'Çanta', clientLabel: 'Klienti' },
  { key: 'aksesore', title: 'Bizhuteri & kurora', icon: '💍', desc: 'Bizhuteri, vello, kurora dhe aksesorë nusesh.', navItem: 'Aksesorët', itemOne: 'Aksesor', itemMany: 'Aksesorë', clientLabel: 'Klientja' },
  { key: 'pajisje', title: 'Pajisje & inventar eventesh', icon: '🎪', desc: 'Karrige, tavolina, tenda, ndriçim dhe pajisje të tjera me qira.', navItem: 'Pajisjet', itemOne: 'Pajisje', itemMany: 'Pajisje', clientLabel: 'Klienti' },
  { key: 'dasma', title: 'Salla dasmash', icon: '💒', desc: 'Salla dhe lokale për dasma, kapacitet dhe kalendar rezervimesh.', navItem: 'Sallat', itemOne: 'Sallë', itemMany: 'Salla', clientLabel: 'Çifti' },
  { key: 'evente', title: 'Dekor & organizim eventesh', icon: '🎉', desc: 'Dekor, ditëlindje, festa dhe paketa organizimi.', navItem: 'Dekoret', itemOne: 'Dekor', itemMany: 'Dekore', clientLabel: 'Klienti' },
  { key: 'dj', title: 'DJ & muzikë', icon: '🎧', desc: 'Paketa DJ dhe muzikë live me kalendar disponueshmërie.', navItem: 'Paketat DJ', itemOne: 'Paketë', itemMany: 'Paketa', clientLabel: 'Klienti' },
  { key: 'fotograf', title: 'Fotograf & video', icon: '📷', desc: 'Paketa fotografike dhe video për dasma e evente.', navItem: 'Paketat foto', itemOne: 'Paketë', itemMany: 'Paketa', clientLabel: 'Klienti' }
];

export function getModule(key: string): ModuleDef {
  return MODULES.find((m) => m.key === key) || MODULES[0];
}
