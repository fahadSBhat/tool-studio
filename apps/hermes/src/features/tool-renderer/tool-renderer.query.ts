'use client';

import { useMutation, useQuery, useQueryClient } from '@studio/hephaestus/query';

import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SaveRecordInput,
} from '@/features/studio/studio.services';

import { RECORDS_QUERY_KEY } from './tool-renderer.constants';

export const useRecords = (toolId: string, enabled: boolean) =>
  useQuery({
    queryKey: [RECORDS_QUERY_KEY, toolId],
    queryFn: () => listRecords(toolId),
    enabled,
  });

export const useSaveRecord = (toolId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveRecordInput) => saveRecord(toolId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [RECORDS_QUERY_KEY, toolId] }),
  });
};

export const useDeleteRecord = (toolId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recordId: string) => deleteRecord(toolId, recordId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [RECORDS_QUERY_KEY, toolId] }),
  });
};
