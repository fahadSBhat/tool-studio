import { cookies } from 'next/headers';

export const getServerContext = async () => ({ cookie: (await cookies()).toString() });
