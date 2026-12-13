'use client';

import { useMutation } from '@studio/hephaestus/query';

import { requestPasswordReset } from './forgot-password.services';

export const useForgotPasswordMutation = () => useMutation({ mutationFn: requestPasswordReset });
