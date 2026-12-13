'use client';

import { useMutation } from '@studio/hephaestus/query';

import { signup } from './signup.services';

export const useSignupMutation = () => useMutation({ mutationFn: signup });
