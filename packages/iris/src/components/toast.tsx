'use client';

import { Toaster as Sonner, toast } from 'sonner';

const Toaster = (props: React.ComponentProps<typeof Sonner>) => <Sonner {...props} />;

export { toast, Toaster };
