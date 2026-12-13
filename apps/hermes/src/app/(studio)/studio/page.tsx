import type { Metadata } from 'next';

import { Studio } from '@/features/studio';

export const metadata: Metadata = { title: 'Studio' };

const StudioPage = () => <Studio />;

export default StudioPage;
