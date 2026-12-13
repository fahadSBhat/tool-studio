import { configureHttp, http } from '@studio/hephaestus/http';

import { getEnvs } from '@/config';

configureHttp({ baseUrl: getEnvs().apiHost });

export { http };
