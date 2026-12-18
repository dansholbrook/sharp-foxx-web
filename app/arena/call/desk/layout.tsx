// Keeps an admin tab title on this Console page (admin-metadata.ts).
import { ADMIN_METADATA } from '../../../admin-metadata';

export const metadata = ADMIN_METADATA;

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
