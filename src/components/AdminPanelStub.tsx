import type { CatalogData } from '../data/catalog';

interface AdminPanelProps {
  initialCatalog: CatalogData;
  onExit: () => void;
  onCatalogUpdated: (next: CatalogData) => void;
}

export function AdminPanel(_props: AdminPanelProps) {
  return null;
}
