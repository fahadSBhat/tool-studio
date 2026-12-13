'use client';

import { Tabs, TabsList, TabsTrigger } from '@studio/iris/components/tabs';
import { useState } from 'react';

import { StudioChat } from '@/features/studio-chat';
import { StudioPreview } from '@/features/studio-preview';
import { StudioShare } from '@/features/studio-share';
import type { StudioView } from '@/types/studio';

import { StudioTopBar } from './studio.components';
import { STUDIO_TEXT } from './studio.constants';
import { useStudioFlow } from './studio.hooks';

export const Studio = () => {
  const { state, dispatch, answer, restore, keep, chooseStyle } = useStudioFlow();
  const [shareOpen, setShareOpen] = useState(false);
  const version = state.versions.find((entry) => entry.number === state.current);

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <StudioTopBar
        version={version}
        device={state.device}
        onDevice={(device) => dispatch({ type: 'device', device })}
        onNew={() => dispatch({ type: 'reset' })}
        onShare={() => setShareOpen(true)}
      />
      <Tabs
        value={state.view}
        onValueChange={(view) => dispatch({ type: 'view', view: view as StudioView })}
        className="shrink-0 border-b lg:hidden"
      >
        <TabsList variant="line" className="w-full">
          <TabsTrigger value="chat" className="flex-1">
            {STUDIO_TEXT.chat}
          </TabsTrigger>
          <TabsTrigger value="preview" className="flex-1">
            {STUDIO_TEXT.preview}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="flex min-h-0 flex-1">
        <StudioChat
          state={state}
          dispatch={dispatch}
          onAnswer={answer}
          onRestore={restore}
          onStyle={chooseStyle}
          active={state.view === 'chat'}
        />
        <StudioPreview
          device={state.device}
          active={state.view === 'preview'}
          version={version}
          versions={state.versions}
          onSelectVersion={(number) => dispatch({ type: 'preview', number })}
          compare={state.compare}
          onCompareView={(view) => dispatch({ type: 'compareView', view })}
          onKeep={keep}
          onCloseCompare={() => dispatch({ type: 'closeCompare' })}
          toolId={state.toolId}
          stage={state.flow?.stage}
        />
      </div>
      <StudioShare open={shareOpen} onOpenChange={setShareOpen} />
    </div>
  );
};
