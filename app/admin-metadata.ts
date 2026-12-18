// The title the Console's pages keep (roles.ts, group 'console'). Their pages are client
// components and cannot export metadata, so each route has a layout.tsx that exports this.
// `absolute` skips the root's "%s · SharpFoxx" template. No description or preview:
// these pages are behind sign-in and are not meant to be shared.
import type { Metadata } from 'next';

export const ADMIN_METADATA: Metadata = {
  title: { absolute: 'SharpFoxx — Admin' },
};
