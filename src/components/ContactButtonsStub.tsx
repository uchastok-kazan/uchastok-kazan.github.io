import type { LocationItem, PlotItem, SiteConfig } from '../data/catalog';

interface ContactButtonsProps {
  plot?: PlotItem | null;
  location?: LocationItem | null;
  siteConfig?: SiteConfig;
  onCopyText: (value: string, message: string) => void;
  variant?: 'compact' | 'card' | 'header';
  source: string;
}

export function openMaxMessenger() {
  // Disabled in realtor white-label edition
}

export function ContactButtons(_props: ContactButtonsProps) {
  return null;
}
